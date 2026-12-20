// @vitest-environment node
import {it,expect,vi} from 'vitest';
import {profiles,simulate,linFrame,receiveBinary,slcan} from '../lib/toolkit/bus-lab';
import {Framer,monitor} from '../lib/toolkit/bus-serial';
import {bytesFromHex} from '../lib/toolkit/more-bus';
for(const p of profiles)it('runs '+p.name,()=>expect(simulate(p.key,p.sample)).toBeTruthy());
it('rejects partial input and overlength payloads',()=>{
  for(const s of ['0g','0x12 3','22 xyz','01 023 0'])expect(()=>bytesFromHex(s)).toThrow();
  expect(()=>simulate('fd','123#'+'12'.repeat(9))).toThrow();
  expect(simulate('fd','123#'+'12'.repeat(64))).toContain('DLC 15');
  expect(()=>simulate('obd','41 0C 12')).toThrow();
  expect(simulate('obd','41 0C 1A F8')).toContain('1726 rpm');
  expect(simulate('j1939','0CF00400#F0 7D 7D 40 1F FF FF FF')).toContain('1000 rpm');
});
it('checks LIN, Modbus and 1-Wire vectors',()=>{
  expect(linFrame(0x12,[0x10,0x20])).toEqual([85,0x92,16,32,0x3d]);
  expect(linFrame(0x3c,[1,2])).toEqual([85,60,1,2,252]);
  expect(simulate('ascii','01 03 00 00 00 0A')).toContain(':01030000000AF2');
  expect(simulate('tcp','0001#01 03 00 00 00 0A')).toBe('00 01 00 00 00 06 01 03 00 00 00 0A');
  expect(simulate('one','31 32 33 34 35 36 37 38 39')).toMatch(/A1$/);
  expect(receiveBinary('rtu','01 03 00 00 00 0A C5 CD').value).toContain('valid');
  expect(()=>receiveBinary('rtu','01 03 00 00 00 0A C5 CC')).toThrow();
});
it('frames split or joined serial data and catches malformed input',()=>{
  const decoder=new Framer('slcan',1),emit=vi.fn(),enc=new TextEncoder();
  decoder.feed(enc.encode('t1232AA'),emit);
  expect(emit).not.toHaveBeenCalled();
  decoder.feed(enc.encode('BB\r\nT0CF004001AB0011\rt123209\r'),emit);
  expect(emit.mock.calls[0][0]).toBe('123#AA BB');
  expect(emit.mock.calls[1][0]).toBe('0CF00400#AB');
  expect(emit.mock.calls[2][1]).toMatch(/length/);
  expect(()=>slcan('t8000')).toThrow();
  const binary=new Framer('raw',2);
  binary.feed(Uint8Array.of(1,2,3),emit);
  expect(binary.remaining).toBe(1);
  binary.feed(Uint8Array.of(4),emit);
  expect(emit.mock.calls.at(-1)?.[0]).toBe('03 04');
});
it('validates NMEA records before use',()=>{
  const stream=new Framer('nmea',1),emit=vi.fn();
  stream.feed(new TextEncoder().encode('$GPGLL,4916.45,N,12311.12,W,225444,A,*1D\r$GPGLL,XYZ*00\n'),emit);
  expect(emit.mock.calls[0][1]).toBeUndefined();
  expect(emit.mock.calls[1][1]).toMatch(/checksum/);
});
it('releases the serial reader and closes only an opened port',async()=>{
 const controller=new AbortController(),readable=new ReadableStream<Uint8Array>({start(c){c.enqueue(Uint8Array.of(5))}});
 const port={open:vi.fn(),readable,close:vi.fn(async()=>{expect(readable.locked).toBe(false)})};
 const options={baudRate:115200,dataBits:8,parity:'none',stopBits:1} as const;
 await monitor(port,options,controller.signal,vi.fn(),b=>{expect(b[0]).toBe(5);controller.abort()});
 expect(port.open).toHaveBeenCalledWith(options);expect(port.close).toHaveBeenCalledOnce();
 await monitor(port,options,controller.signal,vi.fn(),vi.fn());
 expect(port.open).toHaveBeenCalledOnce();
});
