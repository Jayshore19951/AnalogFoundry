'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
function workspace(){
  class Element{
    constructor(text='',value=''){this.textContent=text;this.value=value;this.children=[];this.dataset={};this.files=[];}
    replaceChildren(...children){this.children=children;}
    append(...children){this.children.push(...children);}
    click(){}
  }
  const ids=new Map(), get=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id);};
  const saved=new Map(), downloads=[], confirmations=[];let approve=true;
  const context=vm.createContext({
    document:{getElementById:get,createElement:tag=>new Element()},
    Option:Element,localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},
    confirm:msg=>{confirmations.push(msg);return approve;},
    Blob:class {constructor(parts){this.parts=parts;}},
    URL:{createObjectURL:blob=>{downloads.push(blob.parts.join(''));return 'blob:local';},revokeObjectURL(){}},setTimeout(){},
    ArrayBuffer,Uint8Array,DataView
  });
  for(const p of ['wavex-backup.js','channel-csv.js','app.js'])vm.runInContext(readFileSync('src/'+p,'utf8'),context);
  return {get,saved,downloads,confirmations,setApprove:v=>{approve=v;},async import(type,contents){
    get(type).onclick();get('file').files=[contents];await get('file').onchange();
  }};
}
test('CPS binary import, zone filtering, local project JSON and CSV, and rejected import do not change current workspace',async()=>{
  const ui=workspace(), b=Buffer.alloc(0x200000,255), at=0x1f0000,z=0x1f8000;
  b.fill(0,at,at+44);b.write('CHXB',at);b.writeUInt32LE(1,at+4);b.writeUInt32LE(14652000,at+16);b.writeUInt16LE(1,at+24);b.write('SYNTH',at+30);b[at+42]=1;b[at+43]=7;
  b.fill(0,z,z+184);b.write('WXZN',z);b.write('Test zone',z+4);
  const input={size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
  await ui.import('importBin',input);assert.equal(ui.get('count').textContent,'1 of 1 channels');
  assert.match(ui.get('source').textContent,/WaveX/);
  ui.get('zoneFilter').value='1: Test zone';ui.get('zoneFilter').onchange();assert.equal(ui.get('rows').children.length,1);
  ui.get('save').onclick();const json=JSON.parse(ui.downloads.at(-1));assert.equal(json.channels[0].location,1);assert.equal(json.zones[0].name,'Test zone');
  ui.get('export').onclick();assert.match(ui.downloads.at(-1),/1,SYNTH,146.520000/);assert.match(ui.confirmations.at(-1),/CSV retains/);
  await ui.import('importBin',{size:2,arrayBuffer:async()=>new ArrayBuffer(2)});
  assert.match(ui.get('status').textContent,/Import failed/);assert.equal(ui.get('count').textContent,'1 of 1 channels');
  ui.setApprove(false);
  await ui.import('import',{text:async()=>'Location,Name,Frequency\n2,OTHER,145.000'});
  assert.equal(ui.get('count').textContent,'1 of 1 channels');assert.equal(JSON.parse(ui.saved.values().next().value).channels[0].name,'SYNTH');
});
