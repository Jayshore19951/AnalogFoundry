'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {frame,crc16,readRadio,readPort,Timeout}=require('../src/wavex-serial');
const {decode}=require('../src/wavex-backup');
const CHAN=0x1f0000,ZONE=0x1f8000;
function image(){
  const bytes=Buffer.alloc(0x200000,255);
  bytes.fill(0,CHAN,CHAN+16+12*28);bytes.write('CHXB',CHAN);bytes.writeUInt32LE(12,CHAN+4);
  for(const slot of [1,12]){
    const p=CHAN+16+(slot-1)*28;bytes.writeUInt32LE(14652000,p);bytes.writeUInt16LE(slot,p+8);bytes.write('TEST',p+14);bytes[p+26]=1;bytes[p+27]=7;
  }
  bytes.fill(0,ZONE,ZONE+184);bytes.write('WXZN',ZONE);bytes.write('Test zone',ZONE+4);return bytes;
}
function emulator(memory, options={}){
  let queue=[];const commands=[];
  function respond(bytes){
    if(bytes.length===2048&&bytes.every(x=>x===255))return [];
    const raw=Buffer.from(bytes);
    assert.equal(raw.readUInt16BE(0),0x5aa5);
    assert.equal(raw.readUInt16BE(raw.length-2),crc16(raw.subarray(2,-2)));
    const cmd=String.fromCharCode(raw[2]),address=raw.readUIntBE(3,3);
    const length=raw.readUInt16BE(6);
    assert.equal(raw.length,10+length);
    commands.push({cmd,address,length});
    if(cmd==='H')return [0x41,0x06,0xef,0x40,0x18,0];
    if(cmd==='V')return [6,9,options.minor??4,4,0,0,0,0];
    if(cmd==='Q')return options.failExit?[]:[6];
    if(cmd!=='R')throw Error('Unexpected prohibited command');
    const count=raw.readUInt16BE(8);
    assert.ok((address>=CHAN&&address+count<=CHAN+28016)||(address>=ZONE&&address+count<=ZONE+184));
    assert.ok(count>=1&&count<=256);
    const payload=memory.subarray(address,address+count), crc=crc16(payload)^(options.badCRC?1:0);
    return [6,...payload,crc>>8,crc&255];
  }
  const io={
    async send(bytes){queue.push(...respond(bytes));},
    async take(n){if(queue.length<n)throw new Timeout('Simulated timeout');return Uint8Array.from(queue.splice(0,n));},
    async quiet(){queue=[];}
  };
  return {io,commands,respond};
}
test('CRC standard vector and command/address/length allowlist',()=>{
  assert.equal(crc16(Buffer.from('123456789')),0x31c3);
  assert.deepEqual([...frame('R',CHAN,16).slice(0,10)],[90,165,82,31,0,0,0,2,0,16]);
  for(const cmd of ['W','E','P','F','X'])assert.throws(()=>frame(cmd),/prohibited/);
  for(const [at,n] of [[0,16],[CHAN-1,16],[CHAN+28015,2],[ZONE+183,2],[ZONE,185],[CHAN,257],[CHAN,0],[CHAN,1.5]])assert.throws(()=>frame('R',at,n),/prohibited/);
  assert.throws(()=>frame('H',CHAN),/prohibited/);
});
test('handshake, bounded reads, fragmented tables, decode parity and exit',async()=>{
  const b=image(), em=emulator(b), progress=[];
  const p=await readRadio(em.io,msg=>progress.push(msg));
  assert.deepEqual(p.channels,decode(b).channels);assert.deepEqual(p.zones,decode(b).zones);
  assert.equal(p.firmwareVersion,'9.4');assert.deepEqual(p.channels.map(c=>c.location),[1,12]);
  assert.deepEqual(em.commands.map(x=>x.cmd),['H','V','R','R','R','R','R','Q']);
  assert.match(progress.join(' '),/100%/);
});
test('invalid version stops before any memory request and exits',async()=>{
  const em=emulator(image(),{minor:5});
  await assert.rejects(readRadio(em.io),/Unsupported WaveX firmware/);
  assert.deepEqual(em.commands.map(x=>x.cmd),['H','V','Q']);
});
test('CRC corruption stops immediately; Q is still sent',async()=>{
  const em=emulator(image(),{badCRC:true});
  await assert.rejects(readRadio(em.io),/checksum mismatch/);
  assert.deepEqual(em.commands.map(x=>x.cmd),['H','V','R','Q']);
});
test('invalid channel header does not read channel records or zones',async()=>{
  const b=image();b.writeUInt32LE(1001,CHAN+4);
  const em=emulator(b);await assert.rejects(readRadio(em.io),/channel count/);
  assert.deepEqual(em.commands.map(x=>x.cmd),['H','V','R','Q']);
});
test('failed exit does not return a successful workspace',async()=>{
  const em=emulator(image(),{failExit:true});
  await assert.rejects(readRadio(em.io),/did not acknowledge link exit/);
});
test('Web Serial adapter opens at correct speed, handles fragmented replies and closes port',async()=>{
  const em=emulator(image());let controller,closed=false;
  const port={
    async open(options){
      assert.deepEqual(options,{baudRate:115200,dataBits:8,stopBits:1,parity:'none',flowControl:'none'});
      this.readable=new ReadableStream({start(c){controller=c;}});
      this.writable=new WritableStream({write(bytes){
        const r=em.respond(bytes);if(r.length){controller.enqueue(Uint8Array.from(r.slice(0,1)));controller.enqueue(Uint8Array.from(r.slice(1)));}
      }});
    },
    async close(){assert.equal(this.readable.locked,false);assert.equal(this.writable.locked,false);closed=true;}
  };
  const p=await readPort(port);assert.equal(p.channels.length,2);assert.equal(closed,true);assert.equal(em.commands.at(-1).cmd,'Q');
});
test('failure to open does not close a port the adapter does not own',async()=>{
  let closed=false;const port={readable:{},open:async()=>{throw Error('Already open');},close:async()=>{closed=true;}};
  await assert.rejects(readPort(port),/Already open/);assert.equal(closed,false);
});
