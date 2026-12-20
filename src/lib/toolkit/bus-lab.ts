import {crc16Modbus,bytesFromHex,canBits,parseJ1939,decodeJ1939,obdDecode,modbusFrame,modbusDecode,uartFrame} from './more-bus';

export type Profile={key:string;name:string;group:string;sample:string;hint:string};
const rows=[
 ['Vehicle','can','CAN','123#11 22 33 44','11-bit or 29-bit ID # payload. Use eight ID digits to force extended format.'],
 ['Vehicle','fd','CAN FD','123#00 01 02 03 04 05 06 07 08 09 0A 0B','ID # payload. Checks DLC and data length, without wire timing.'],
 ['Vehicle','j1939','SAE J1939','0CF00400#F0 7D 7D 40 1F FF FF FF','29-bit ID # data. Decodes selected engine and speed signals.'],
 ['Vehicle','obd','OBD-II','41 0C 1A F8','Mode 01 response bytes, starting with 41. No CAN length byte.'],
 ['Vehicle','lin','LIN','12#10 20 30 40','6-bit identifier # data. Generates protected ID and checksum.'],
 ['Vehicle','tp','ISO-TP','03 41 0D 50','Classic CAN normal addressing. Inspect one transport frame per line.'],
 ['Vehicle','uds','UDS','62 F1 90 41 42 43','Inspect diagnostic response payloads without transport headers.'],
 ['Vehicle','j1708','J1708 / J1587','80 54 32','MID and data without checksum. Generates the J1708 envelope.'],
 ['Vehicle','kline','ISO 9141-2','48 6B 10 41 0D 32','Three header bytes and payload. Generates additive checksum.'],
 ['Vehicle','n2k','NMEA 2000','09F80123#00 00 00 00 00 00 00 00','29-bit ID # data. Header inspection only.'],
 ['Industrial','rtu','Modbus RTU','01 03 00 00 00 0A','Unit, function and data without CRC.'],
 ['Industrial','ascii','Modbus ASCII','01 03 00 00 00 0A','Unit, function and data without LRC.'],
 ['Industrial','tcp','Modbus TCP','0001#01 03 00 00 00 0A','Transaction ID # unit, function and data. Generates MBAP header.'],
 ['Serial','uart','UART','48 65 6C 6C 6F','Characters as hex bytes. Shows logical 8N1 framing.'],
 ['Serial','232','RS-232','41 42','Logical serial bytes, 8N1. Electrical levels are not modelled.'],
 ['Serial','485','RS-485','01 03 00 00 00 0A C5 CD','Logical serial bytes, 8N1. Electrical levels and arbitration are not modelled.'],
 ['Serial','nmea','NMEA 0183','GPGLL,4916.45,N,12311.12,W,225444,A','ASCII sentence body without $ or checksum.'],
 ['Chip','i2c','I²C','3C#00 AE','7-bit address # write bytes. Assumes ACK on each byte.'],
 ['Chip','spi','SPI','9F 00 00 00','MOSI bytes, MSB first. Optionally add / followed by equal-length MISO bytes.'],
 ['Chip','one','1-Wire','28 FF 64 1D A2 16 03','Data without checksum. Generates Dallas CRC-8.']
];
export const profiles:Profile[]=rows.map(([group,key,name,sample,hint])=>({group,key,name,sample,hint}));
const hex=(n:number,width=2)=>n.toString(16).toUpperCase().padStart(width,'0');
export const dump=(a:number[])=>a.map(n=>hex(n)).join(' ');
function requireValid(valid:boolean,msg:string):asserts valid{if(!valid)throw Error(msg)}
export function linFrame(id:number,data:number[],classic=false){
  requireValid(Number.isInteger(id)&&id>=0&&id<=61,'Use LIN ID 00–3D. 3E and 3F are reserved.');
  requireValid(data.length>=1&&data.length<=8,'LIN needs 1–8 bytes.');
  const b=(i:number)=>(id>>i)&1;
  const pid=id|((b(0)^b(1)^b(2)^b(4))<<6)|((1^b(1)^b(3)^b(4)^b(5))<<7);
  let check=classic||id>=60?0:pid;
  for(const n of data){check+=n;if(check>255)check-=255}
  return [0x55,pid,...data,255-check];
}
export function simulate(key:string,line:string,classic=false):string{
  const s=line.trim();
  requireValid(s.length>0&&s.length<=2048,'Enter one frame of at most 2048 characters.');
  if(key==='nmea'){
    requireValid(/^[A-Z0-9]{5},[ -~]*$/.test(s)&&!/[*$]/.test(s)&&s.length<=76,'Expected an ASCII sentence body of up to 76 characters.');
    return '$'+s+'*'+hex([...s].reduce((v,c)=>v^c.charCodeAt(0),0))+' + CR LF';
  }
  const addressed=['can','fd','j1939','n2k','lin','tcp','i2c'].includes(key);
  const split=addressed?s.split('#'):['0',s];
  requireValid(split.length===2&&/^[\da-f]{1,8}$/i.test(split[0].trim()),'Use hex ID # bytes.');
  const addr=split[0].trim(),id=parseInt(addr,16),parts=split[1].split('/');
  requireValid(parts.length===1||key==='spi'&&parts.length===2,'Unexpected separator.');
  const data=bytesFromHex(parts[0]),n=data.length;
  requireValid(n<=256&&(n>0||['can','fd'].includes(key)),'Check payload length (1–256 bytes).');
  const sum=data.reduce((a,b)=>a+b,0)&255,lrc=(-sum)&255;
  if(['can','fd','j1939','n2k'].includes(key)){
    const extended=addr.length>3||id>0x7ff||key==='j1939'||key==='n2k';
    requireValid(id<=0x1fffffff,'CAN ID exceeds 29 bits.');
    const label=(extended?'29-bit':'11-bit')+' · ID '+hex(id,extended?8:3);
    if(key==='fd'){
      const dlc=[0,1,2,3,4,5,6,7,8,12,16,20,24,32,48,64].indexOf(n);
      requireValid(dlc>=0,'CAN FD supports 0–8, 12, 16, 20, 24, 32, 48 or 64 bytes.');
      return label+' · DLC '+dlc+' · '+n+' bytes · CRC-'+(n<=16?17:21);
    }
    const frame=canBits({id,extended,data});
    if(key==='can')return label+' · DLC '+n+' · CRC-15 '+hex(frame.crc,4)+' · '+frame.total+' bits incl. intermission';
    const j=parseJ1939(id);
    const signals=key==='n2k'?[]:decodeJ1939(j.pgn,data).map(f=>f.name+' '+f.value);
    return ['PGN '+j.pgn,'Priority '+j.priority,'Source '+j.sa,...(j.da===null?[]:['Destination '+j.da]),...signals].join(' · ');
  }
  switch(key){
    case 'lin':return 'Sync · protected ID · data · checksum ('+(classic||id>=60?'classic':'enhanced')+')   '+dump(linFrame(id,data,classic));
    case 'obd':{
      requireValid(data[0]===65&&n>=3,'Expected a Mode 01 response starting 41 PID data.');
      const r=obdDecode(data[1],data[2],data[3]);
      if(!r)return 'PID '+hex(data[1])+' · no signal definition';
      requireValid(n===([12,16,66].includes(data[1])?4:3),'Unexpected byte count for this PID.');
      return r.name+' · '+r.value;
    }
    case 'tp':{
      const type=data[0]>>4,v=data[0]&15;
      requireValid(n<=8&&n>=2,'Classic transport frames use 2–8 bytes.');
      if(type===0){requireValid(v>0&&v<n,'Invalid single-frame length.');return 'Single · '+dump(data.slice(1,v+1))}
      if(type===1){const length=v*256+data[1];requireValid(n===8&&length>7,'Invalid first frame or unsupported extended length.');return 'First · '+length+' bytes expected'}
      if(type===2)return 'Consecutive · sequence '+v+' · '+dump(data.slice(1));
      requireValid(type===3&&n>=3&&v<3,'Invalid flow control frame.');
      return 'Flow control · '+['Continue','Wait','Overflow'][v]+' · block '+data[1]+' · STmin 0x'+hex(data[2]);
    }
    case 'uds':{
      if(data[0]===127){requireValid(n===3,'A negative response needs three bytes.');return 'Negative response · service '+hex(data[1])+' · code '+hex(data[2])}
      requireValid(data[0]===98&&n>=4,'Supported responses start with 62 or 7F.');
      return 'Read data response · DID '+dump(data.slice(1,3)).replace(' ','')+' · '+dump(data.slice(3));
    }
    case 'j1708':requireValid(n>=2&&n<=20,'Use 2–20 bytes before checksum.');return 'MID '+data[0]+' · '+dump([...data,lrc]);
    case 'kline':requireValid(n>=4&&n<=10,'Expected 3 header and 1–7 data bytes.');return 'With checksum · '+dump([...data,sum]);
    case 'rtu':case 'ascii':case 'tcp':{
      requireValid(n>=2&&n<=254,'Expected unit and function, up to 254 bytes.');
      if(key==='ascii')return ':'+dump([...data,lrc]).replaceAll(' ','')+' + CR LF';
      if(key==='tcp'){requireValid(id<=65535,'Transaction ID exceeds 16 bits.');return dump([id>>8,id&255,0,0,0,n,...data])}
      const frame=modbusFrame(data);
      return dump(frame)+' · '+modbusDecode(frame).slice(1).join(' · ');
    }
    case 'uart':case '232':case '485':return n*10+' bits · 8N1 · '+data.map(byte=>uartFrame(byte,{baud:9600,data:8,parity:'none',stop:1}).bits.join('')).join(' ');
    case 'i2c':requireValid(id<128,'Use a 7-bit address.');return 'START · '+dump([id<<1,...data]).split(' ').map(v=>v+' ACK').join(' · ')+' · STOP';
    case 'spi':{
      const miso=parts.length===2?bytesFromHex(parts[1]):null;
      requireValid(!miso||miso.length===n,'MISO and MOSI must have equal byte counts.');
      return n*8+' clocks · MOSI '+dump(data)+(miso?' · MISO '+dump(miso):'');
    }
    case 'one':{
      let crc=0;for(const x of data){crc^=x;for(let i=0;i<8;i++)crc=(crc>>1)^((crc&1)?0x8c:0)}
      return 'With CRC-8 · '+dump([...data,crc]);
    }
    default:throw Error('Unknown protocol.');
  }
}
export function slcan(s:string){
  const m=/^(t[0-9a-fA-F]{3}|T[0-9a-fA-F]{8})([0-8])([0-9a-fA-F]*)$/.exec(s);
  requireValid(!!m,'Expected an SLCAN t or T data frame.');
  const id=m[1].slice(1),count=Number(m[2])*2;
  requireValid(parseInt(id,16)<=(id.length===3?0x7ff:0x1fffffff)&&(m[3].length===count||m[3].length===count+4),'Invalid SLCAN ID or length.');
  return id+'#'+dump(bytesFromHex(m[3].slice(0,count)));
}

export function receiveBinary(key:string,line:string){
  const frame=bytesFromHex(line);
  if(key==='rtu'){
    requireValid(frame.length>=4&&crc16Modbus(frame)===0,'Invalid Modbus RTU frame or CRC.');
    return {raw:dump(frame.slice(0,-2)),value:modbusDecode(frame).join(' · ')};
  }
  if(['uart','232','485','obd','tp','uds'].includes(key)) return {raw:line,value:simulate(key,line)};
  return {raw:line,value:'Raw record · '+frame.length+' bytes · edit to apply the profile format'};
}
