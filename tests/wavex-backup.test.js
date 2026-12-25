'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {decode,SIZE}=require('../src/wavex-backup');
const csv=require('../src/channel-csv');
const BASE=0x1f0000, ZONES=0x1f8000;
function fixture(){
  const b=Buffer.alloc(SIZE,255);
  b.write('CHXB',BASE);b.writeUInt32LE(5,BASE+4);
  b.fill(0,BASE+8,BASE+16+5*28);
  b.write('WXZN',ZONES);b.fill(0,ZONES+4,ZONES+184);b.write('Example A',ZONES+4);b.write('Example B',ZONES+16);
  function record(slot,{freq=14652000,shift=0,code=0,tone=0,flags=8,name='TEST',zone=1,mode=1,power=3}={}){
    const p=BASE+16+(slot-1)*28;
    b.writeUInt32LE(freq,p);b.writeInt32LE(shift,p+4);b.writeUInt16LE(slot,p+8);b.writeUInt16LE(code,p+10);
    b[p+12]=tone;b[p+13]=flags;b.write(name,p+14,12,'ascii');b[p+26]=zone;b[p+27]=(mode<<2)|power;
  }
  record(1,{shift:-60000,tone:13,flags:8, name:'SYNTH RPTR'});
  record(3,{freq:16255000,flags:3,zone:0,mode:0,power:0,name:'RX ONLY'});
  record(4,{code:0o23,flags:8|4|16|64,zone:2,mode:2,power:2,name:'DCS'});
  record(5,{freq:43300000,shift:10000000,tone:13,code:9<<9,flags:8,zone:2,mode:3,power:1,name:'CROSS'});
  return b;
}
test('complete backup, sparse slots, zone names, signed shifts, modes, power, skip, and tones',()=>{
  const p=decode(fixture());assert.equal(p.slotCount,5);assert.deepEqual(p.channels.map(c=>c.location),[1,3,4,5]);
  assert.equal(p.zones.length,15);assert.equal(p.zones[0].name,'Example A');assert.equal(p.channels[0].zone,'1: Example A');
  const [a,b,c,d]=p.channels;
  assert.equal(a.rx,146.52);assert.equal(a.tx,145.92);assert.equal(a.toneMode,'Tone');assert.equal(a.txTone,100);
  assert.equal(b.rxOnly,true);assert.equal(b.skip,true);assert.equal(b.mode,'Auto');assert.equal(b.power,"Radio's setting");assert.equal(b.zoneId,0);assert.equal(b.rxToneFollowsRadio,true);
  assert.equal(c.toneMode,'DTCS');assert.equal(c.dtcs,'023');assert.equal(c.rxDtcs,'023');assert.equal(c.polarity,'NR');assert.equal(c.power,'Mid');
  assert.equal(d.toneMode,'Cross');assert.equal(d.cross,'Tone->Tone');assert.equal(d.rxTone,88.5);assert.equal(d.txTone,100);assert.equal(d.tx,533);
});
test('subarray byte offset is honored and source never modified',()=>{
  const b=Buffer.concat([Buffer.alloc(7),fixture(),Buffer.alloc(4)]), before=Buffer.from(b);
  assert.equal(decode(b.subarray(7,7+SIZE)).channels.length,4);assert.deepEqual(b,before);
});
test('rejects wrong size, wrong signature, count overflow, malformed zone and unsupported mode',()=>{
  assert.throws(()=>decode(Buffer.alloc(100)),/2 MiB/);
  assert.throws(()=>decode(Buffer.alloc(SIZE)),/CHXB/);
  const b=fixture();b.writeUInt32LE(1001,BASE+4);assert.throws(()=>decode(b),/count/);
  const c=fixture();c.write('BAD!',ZONES);assert.throws(()=>decode(c),/zone table/);
  const d=fixture();d[BASE+16+27]=7<<2;assert.throws(()=>decode(d),/mode/);
});
test('erased zone table is accepted; absent stored channel list is not synthesized',()=>{
  const b=fixture();b.fill(255,ZONES,ZONES+184);assert.equal(decode(b).zones[0].name,'');b.fill(255,BASE,BASE+16);assert.throws(()=>decode(b),/CHXB/);
});
test('CSV preserves sparse locations, signed and split offsets, receive-only, tone codes, and nominal power',()=>{
  const p=decode(fixture()), out=csv.encode(p.channels), rows=csv.parse(out), imported=csv.decode(out);
  assert.equal(rows.length,5);assert.deepEqual(imported.map(c=>c.location),[1,3,4,5]);
  assert.equal(rows[1][3],'-');assert.equal(rows[2][3],'off');assert.equal(rows[2][15],'8W');
  assert.equal(rows[3][15],'5W');assert.equal(rows[4][3],'split');assert.equal(rows[4][4],'533.000000');
  assert.equal(imported[0].tx,145.92);assert.equal(imported[2].polarity,'NR');
  assert.match(rows[2][16],/RX tone follows radio/);
});
test('CSV standard cross-mode syntax, quoted commas, escaped quotes and line endings',()=>{
  const c=decode(fixture()).channels[0];c.name='A,"B"';c.cross='None->DTCS';c.toneMode='Cross';
  const [d]=csv.decode(csv.encode([c]));assert.equal(d.name,c.name);assert.equal(d.cross,'->DTCS');
  assert.throws(()=>csv.parse('a,"b'),/Unclosed/);assert.throws(()=>csv.parse('a,"b"x'),/Malformed/);
});
