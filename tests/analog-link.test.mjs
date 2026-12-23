import test from 'node:test';
import assert from 'node:assert/strict';
import {crc16,frame,channelCount,decodeChannels,ReadOnlyLink} from '../src/analog-link.mjs';
const bytes=s=>new TextEncoder().encode(s);
function fixture(){
  const header=new Uint8Array(16);header.set(bytes('CHXB'));new DataView(header.buffer).setUint32(4,3,true);
  const records=new Uint8Array(84),d=new DataView(records.buffer);
  d.setUint32(0,14694000,true);d.setInt32(4,-60000,true);d.setUint16(8,1,true);records[12]=13;records[13]=8;records.set(bytes('Repeater'),14);records[26]=1;records[27]=(1<<2)|3;
  const p=28;d.setUint32(p,16255000,true);d.setUint16(p+8,2,true);records[p+13]=3;records.set(bytes('Weather'),p+14);records[p+27]=(2<<2)|1;
  const zones=new Uint8Array(184);zones.set(bytes('WXZN'));zones.set(bytes('Local'),4);
  return {header,records,zones};
}
test('XMODEM check vector and exact hello packet',()=>{
  assert.equal(crc16(bytes('123456789')),0x31c3);
  const f=frame('H');assert.deepEqual([...f.slice(0,8)],[90,165,72,0,0,0,0,0]);
  assert.equal(crc16(f.slice(2,-2)),(f.at(-2)<<8)|f.at(-1));
});
test('only read commands and data region are permitted',()=>{
  for(const cmd of ['W','E','T','L'])assert.throws(()=>frame(cmd));
  assert.throws(()=>frame('R',0,Uint8Array.of(0,1)));
  assert.throws(()=>frame('R',0x1f0000,Uint8Array.of(0,0)));
  assert.throws(()=>frame('R',0x1f0000,Uint8Array.of(1,1)));
  assert.doesNotThrow(()=>frame('R',0x1f0000,Uint8Array.of(0,16)));
});
test('decodes channel holes, offset, TX tone, zone and RX-only flag',()=>{
  const {header,records,zones}=fixture(),p=decodeChannels(header,records,zones);
  assert.equal(p.channels.length,2);
  assert.equal(p.channels[0].tx,146.34);assert.equal(p.channels[0].txTone,100);
  assert.equal(p.channels[0].zone,'Local');assert.equal(p.channels[0].toneMode,'Tone');
  assert.equal(p.channels[1].rxOnly,true);assert.equal(p.channels[1].mode,'NFM');
});
test('empty, malformed and truncated backups',()=>{
  assert.equal(channelCount(new Uint8Array(16).fill(255)),0);
  assert.throws(()=>channelCount(new Uint8Array(16)));
  const {header,records,zones}=fixture();
  assert.throws(()=>decodeChannels(header,records.subarray(1),zones));
});
function mockPort({corrupt=false,major=9,minor=3}={}){
  const {header,records,zones}=fixture(),cmds=[];
  let controller;
  return {cmds,async open(){this.readable=new ReadableStream({start(c){controller=c}});this.writable=new WritableStream({write:f=>{
    if(f[0]===255)return;
    const cmd=String.fromCharCode(f[2]);cmds.push(cmd);
    let v;
    if(cmd==='H')v=Uint8Array.of(6,0xc4,0x60,0x15,0);
    else if(cmd==='V')v=Uint8Array.of(6,major,minor,3,3,0,65,70);
    else if(cmd==='Q')v=Uint8Array.of(6);
    else if(cmd==='R'){
      const addr=(f[3]<<16)|(f[4]<<8)|f[5],n=(f[8]<<8)|f[9];
      const b=addr===0x1f0000?header:addr===0x1f8000?zones:records.subarray(addr-0x1f0010,addr-0x1f0010+n);
      const crc=crc16(b)^(corrupt?1:0);v=Uint8Array.of(6,...b,crc>>>8,crc&255);
    }
    // Deliver partial chunks, like a USB serial stream.
    controller.enqueue(v.subarray(0,1));if(v.length>1)controller.enqueue(v.subarray(1));
  }});},async close(){this.closed=true}};
}
test('mock serial identification, channel read and graceful close',async()=>{
  const p=mockPort(),l=new ReadOnlyLink(p);
  const id=await l.connect();assert.equal(id.backend,'AF-UV development');
  const b=await l.backup();assert.equal(b.project.channels.length,2);
  await l.close(true);assert.equal(p.closed,true);assert.deepEqual(p.cmds,['H','V','R','R','R','Q']);
});
test('rejects unsupported version and corrupted radio data',async()=>{
  let p=mockPort({minor:2}),l=new ReadOnlyLink(p);
  try{await assert.rejects(l.connect(),/Only WaveX/)}finally{await l.close()}
  assert.deepEqual(p.cmds,['H','V']);
  p=mockPort({corrupt:true});l=new ReadOnlyLink(p);
  try{await l.connect();await assert.rejects(l.backup(),/CRC/)}finally{await l.close()}
});
