import {dump,slcan} from './bus-lab';
export type SerialOptions={baudRate:number;dataBits:7|8;stopBits:1|2;parity:'none'|'even'|'odd'};
export type Port={
  open(options:SerialOptions):Promise<void>;
  readable:ReadableStream<Uint8Array>|null;
  close():Promise<void>;
  getInfo?():{usbVendorId?:number;usbProductId?:number};
};
export type SerialBrowser={serial?:{requestPort():Promise<Port>}};
export type CaptureMode='raw'|'hex'|'slcan'|'nmea';
export class Framer {
  private pending='';
  private overflow=false;
  constructor(private mode:CaptureMode,private length:number){
    if(!Number.isInteger(length)||length<1||length>256)throw Error('Choose 1–256 bytes per record.');
  }
  feed(chunk:Uint8Array,emit:(raw:string,error?:string)=>void){
    for(const b of chunk){
      if(this.mode==='raw'){
        this.pending+=String.fromCharCode(b);
        if(this.pending.length===this.length){emit(dump(Array.from(this.pending,c=>c.charCodeAt(0))));this.pending=''}
      }else if(b===10||b===13){
        const line=this.pending.trim();this.pending='';
        if(this.overflow){this.overflow=false;emit('','Record exceeds 2048 characters.');continue}
        if(!line)continue;
        try{
          if(this.mode==='slcan')emit(slcan(line));
          else if(this.mode==='nmea'){
            const m=/^\$([^*]+)\*([0-9a-f]{2})$/i.exec(line);
            if(!m||[...m[1]].reduce((v,c)=>v^c.charCodeAt(0),0)!==parseInt(m[2],16))throw Error('Invalid NMEA checksum.');
            emit(m[1]);
          }else emit(line);
        }catch(e){emit(line,(e as Error).message)}
      }else if(this.pending.length>=2048)this.overflow=true;
      else this.pending+=String.fromCharCode(b);
    }
  }
  get remaining(){return this.pending.length}
}
// Only the receive stream is acquired. Always release its lock before closing.
export async function monitor(port:Port,opts:SerialOptions,signal:AbortSignal,ready:()=>void,receive:(bytes:Uint8Array)=>void){
  if(signal.aborted)return;
  await port.open(opts);
  let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
  const stop=()=>{void reader?.cancel().catch(()=>{})};
  try{
    if(signal.aborted)return;
    if(!port.readable)throw Error('The selected port has no receive stream.');
    reader=port.readable.getReader();
    signal.addEventListener('abort',stop,{once:true});
    ready();
    while(!signal.aborted){
      const {done,value}=await reader.read();
      if(done)break;
      if(!signal.aborted)receive(value);
    }
  }finally{
    signal.removeEventListener('abort',stop);
    reader?.releaseLock();
    await port.close();
  }
}
