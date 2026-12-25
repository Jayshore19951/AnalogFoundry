'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
function workspace(serialApi, serialDriver){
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
    URL:{createObjectURL:blob=>{downloads.push(typeof blob.parts[0]==='string'?blob.parts.join(''):blob.parts[0]);return 'blob:local';},revokeObjectURL(){}},setTimeout(){},
    ArrayBuffer,Uint8Array,DataView,AbortController,crypto:require('node:crypto').webcrypto,navigator:{serial:serialApi},WaveXSerial:serialDriver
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

test('CPS USB success, declined replacement, failure and unsupported browser',async()=>{
  const disabled=workspace();assert.equal(disabled.get('readRadio').disabled,true);
  let failed=false, name='LIVE', requests=0;
  const port={};
  const ui=workspace({async requestPort(){requests++;return port;}},{async readPort(p,progress){
    assert.equal(p,port);progress('Reading...');
    if(failed)throw Error('checksum mismatch');
    return {version:1,profile:'WaveX UV-32 live read',firmwareVersion:'9.4',channels:[{location:1,name,rx:146.52,tx:146.52}],zones:[]};
  }});
  await ui.get('readRadio').onclick();
  assert.match(ui.get('radioStatus').textContent,/Read 1 channels from WaveX 9.4/);
  assert.equal(ui.get('readRadio').disabled,false);
  const snapshot=ui.saved.values().next().value;
  assert.match(snapshot,/LIVE/);
  ui.setApprove(false);name='OTHER';await ui.get('readRadio').onclick();
  assert.match(ui.get('radioStatus').textContent,/existing workspace retained/i);
  assert.equal(ui.saved.values().next().value,snapshot);
  failed=true;await ui.get('readRadio').onclick();
  assert.match(ui.get('radioStatus').textContent,/checksum mismatch/);
  assert.equal(ui.saved.values().next().value,snapshot);assert.equal(requests,3);
});

test('CPS checks connection, downloads exact backup bytes and SHA, and preserves workspace',async()=>{
  const image=new Uint8Array(0x200000).fill(42), info={firmwareVersion:'9.4',chipId:'EF4015',memoryBytes:0x200000};
  let fail=false, requests=0;
  const ui=workspace({async requestPort(){requests++;return {};}},{async readPort(p,progress,opts){
    opts.onInfo(info);
    if(opts.mode==='identify')return info;
    assert.equal(opts.mode,'backup');opts.onProgress(image.length,image.length);
    if(fail)throw Error('checksum mismatch');
    return {bytes:image,info};
  }});
  await ui.get('identifyRadio').onclick();assert.match(ui.get('radioInfo').textContent,/EF4015/);
  assert.match(ui.get('radioStatus').textContent,/Connection successful/);
  ui.setApprove(false);await ui.get('backupRadio').onclick();assert.equal(requests,1);
  ui.setApprove(true);await ui.get('backupRadio').onclick();
  assert.equal(ui.downloads.length,1);assert.equal(ui.downloads[0],image);
  assert.match(ui.get('backupHash').textContent,new RegExp(require('node:crypto').createHash('sha256').update(image).digest('hex')));
  assert.equal(ui.saved.size,0);
  fail=true;await ui.get('backupRadio').onclick();assert.equal(ui.downloads.length,1);
  assert.match(ui.get('radioStatus').textContent,/checksum mismatch/);
  assert.equal(ui.get('backupRadio').disabled,false);
});
