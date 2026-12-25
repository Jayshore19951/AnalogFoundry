'use strict';
const $=id=>document.getElementById(id), form=$('form'), key='analogfoundry-cps-v1';
const defaults=()=>({name:'',zone:'Zone 1',rx:146.52,tx:146.52,rxOnly:false,mode:'FM',toneMode:'',txTone:88.5,rxTone:88.5,dtcs:'023',rxDtcs:'023',polarity:'NN',power:'High',skip:false,cross:'Tone->Tone',rxToneFollowsRadio:false});
const empty=()=>({version:1,profile:'UV-32-workspace',channels:[],zones:[]});
let project=empty(), editing=-1, fileMode='';
const status=s=>{$('status').textContent=s};
const isWaveX=()=>['WaveX UV-32 backup','WaveX UV-32 live read'].includes(project.profile);
function persist(){
  try{localStorage.setItem(key,JSON.stringify(project));status('Saved locally. Export JSON for a portable workspace backup.');}
  catch(e){status('Browser storage unavailable; save a JSON backup.');}
}
function validate(c){
  if(!c||typeof c.name!=='string'||!c.name.trim())throw Error('Invalid channel name.');
  const v={...defaults(),...c,rx:Number(c.rx),tx:Number(c.tx),cross:ChannelCSV.crossNorm(c.cross)};
  if(!Number.isFinite(v.rx)||v.rx<=0||v.rx>9999||!Number.isFinite(v.tx)||v.tx<=0||v.tx>9999)throw Error('Invalid channel frequency.');
  if(!['Auto','FM','NFM','AM','USB'].includes(v.mode)||!['','Tone','TSQL','DTCS','Cross'].includes(v.toneMode))throw Error('Unsupported mode or tone mode.');
  for(const field of ['txTone','rxTone'])if(!Number.isFinite(Number(v[field])))throw Error('Invalid CTCSS frequency.');
  for(const field of ['dtcs','rxDtcs'])if(!/^[0-7]{3}$/.test(v[field]))throw Error('Invalid DCS code.');
  if(!['NN','NR','RN','RR'].includes(v.polarity))throw Error('Invalid DCS polarity.');
  if(typeof v.zone!=='string'||!v.zone.trim())throw Error('Invalid zone.');
  if(v.location!==undefined&&(!Number.isInteger(v.location)||v.location<0||v.location>99999))throw Error('Invalid channel location.');
  return v;
}
function normalize(data){
  if(!data||data.version!==1||!Array.isArray(data.channels))throw Error('Unsupported project format.');
  const channels=data.channels.map(validate), used=new Set();
  for(const c of channels){if(c.location===undefined)continue;if(used.has(c.location))throw Error('Duplicate channel location '+c.location);used.add(c.location);}
  let next=0;
  for(const c of channels)if(c.location===undefined){while(used.has(next))next++;c.location=next;used.add(next);}
  return {...empty(),...data,channels,zones:Array.isArray(data.zones)?data.zones:[]};
}
function nextLocation(){
  const used=new Set(project.channels.map(c=>c.location));let n=1;while(used.has(n))n++;return n;
}
function render(){
  const channels=project.channels, selected=$('zoneFilter').value;
  const namedZones=project.zones.filter(z=>z&&Number.isInteger(z.id)&&typeof z.name==='string'&&z.name).map(z=>z.id+': '+z.name);
  const zones=[...new Set([...namedZones,...channels.map(c=>c.zone)])].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  $('zoneFilter').replaceChildren(new Option('All zones',''),...zones.map(z=>new Option(z,z)));
  $('zoneFilter').value=zones.includes(selected)?selected:'';
  const q=$('search').value.toLowerCase();$('rows').replaceChildren();let n=0;
  channels.forEach((c,i)=>{
    if($('zoneFilter').value&&c.zone!==$('zoneFilter').value)return;
    if(!`${c.name} ${c.rx} ${c.tx} ${c.location}`.toLowerCase().includes(q))return;
    n++;const tr=document.createElement('tr');
    [c.location,c.name,c.zone,Number(c.rx).toFixed(5),c.rxOnly?'RX only':Number(c.tx).toFixed(5),c.mode,c.power,(c.toneMode||'None')+(c.rxToneFollowsRadio?' (radio RX)':'')].forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.append(td);});
    const td=document.createElement('td');
    const actions=[['Edit',()=>edit(i)],['Copy',()=>{close();const copy={...c,location:nextLocation(),name:(c.name+' copy').slice(0,32)};channels.splice(i+1,0,copy);persist();render();}],['Delete',()=>{if(confirm('Delete this channel from the workspace?')){channels.splice(i,1);close();persist();render();}}]];
    actions.forEach(([label,fn])=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;td.append(b);});tr.append(td);$('rows').append(tr);
  });
  $('count').textContent=`${n} of ${channels.length} channels`;
  $('source').textContent=project.profile==='WaveX UV-32 live read'?'WaveX live read '+(project.firmwareVersion||'')+' · offline copy':isWaveX()?'WaveX memory backup · offline copy':'Offline channel workspace';
  $('zoneSummary').textContent=zones.length?zones.length+' workspace zones':'No zones';
  $('importWarnings').textContent=Array.isArray(project.warnings)?project.warnings.join(' '):'';
}
function edit(i){
  editing=i;const c=i<0?defaults():project.channels[i];
  const power=form.elements.namedItem('power');
  for(const opt of [...power.options])if(opt.dataset.custom)opt.remove();
  if(![...power.options].some(opt=>opt.value===c.power)){const opt=new Option(c.power,c.power);opt.dataset.custom='1';power.add(opt);}
  for(const [k,v] of Object.entries({...defaults(),...c})){
    const el=form.elements.namedItem(k);if(!el)continue;
    if(el.type==='checkbox')el.checked=Boolean(v);else el.value=v;
  }
  $('offset').value='';$('editTitle').textContent=i<0?'Add channel':'Edit channel '+c.location;
  $('editor').hidden=false;$('editor').scrollIntoView({behavior:'smooth'});form.elements.name.focus();
}
function close(){editing=-1;$('editor').hidden=true;}
$('add').onclick=()=>edit(-1);$('cancel').onclick=close;$('search').oninput=render;$('zoneFilter').onchange=render;
$('calc').onclick=()=>{const rx=Number(form.elements.rx.value), off=$('offset').value;if(!rx||off===''){status('Enter an RX frequency and offset first.');return;}form.elements.tx.value=(rx+Number(off)).toFixed(6);};
form.onsubmit=e=>{
  e.preventDefault();
  const old=editing<0?{location:nextLocation()}:project.channels[editing], c={...old};
  for(const el of form.elements){if(!el.name)continue;c[el.name]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;}
  // Preserve a WaveX zone identifier only when the selected label is unchanged.
  if(old.zone!==c.zone){delete c.zoneId;const found=project.zones.find(z=>c.zone===z.id+': '+(z.name||'Unnamed zone'));if(found)c.zoneId=found.id;else if(c.zone==='Unassigned')c.zoneId=0;}
  try{const v=validate(c);if(editing<0)project.channels.push(v);else project.channels[editing]=v;close();persist();render();}catch(err){status(err.message);}
};
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('new').onclick=()=>{if(confirm('Start a new project? Save your current project first if needed.')){project=empty();close();persist();render();}};
$('save').onclick=()=>download('analogfoundry-codeplug.json',JSON.stringify(project,null,2),'application/json');
function choose(mode){fileMode=mode;$('file').accept=mode==='json'?'.json':mode==='bin'?'.bin':'.csv';$('file').value='';$('file').click();}
$('load').onclick=()=>choose('json');$('import').onclick=()=>choose('csv');$('importBin').onclick=()=>choose('bin');
$('file').onchange=async()=>{
  const f=$('file').files[0];if(!f)return;
  const mode=fileMode;
  try{
    let next;
    if(mode==='bin'){
      if(f.size!==WaveXBackup.SIZE)throw Error('Expected a complete 2 MiB WaveX memory backup.');
      next=WaveXBackup.decode(await f.arrayBuffer());
    }else if(mode==='json')next=JSON.parse(await f.text());
    else next={...empty(),channels:ChannelCSV.decode(await f.text())};
    next=normalize(next);
    if(project.channels.length&&!confirm('Replace current workspace channels? Save JSON first to keep them.'))return;
    project=next;close();persist();render();
    status('Imported '+project.channels.length+' channels into the offline workspace. No radio connection or write.');
  }catch(e){status('Import failed: '+e.message);}
};
$('export').onclick=()=>{
  try{
    if(isWaveX()&&!confirm('CSV retains channel numbers and channel fields, but not native zone membership or inherited RX/power settings. Save JSON for those details. Export CSV anyway?'))return;
    download('analogfoundry-chirp.csv',ChannelCSV.encode(project.channels),'text/csv;charset=utf-8');
    status('Exported CSV. Review it in CHIRP before use; this app cannot program a radio.');
  }catch(e){status('Export failed: '+e.message);}
};
const serialApi=typeof navigator!=='undefined'?navigator.serial:null;
const radioButtons=['readRadio','identifyRadio','backupRadio'];
let transfer=null;
const report=message=>{$('radioStatus').textContent=message;};
const showInfo=info=>{
  $('radioInfo').textContent='WaveX '+info.firmwareVersion+' · flash JEDEC '+info.chipId+' · '+(info.memoryBytes?info.memoryBytes/1048576+' MiB memory':'unknown memory capacity');
};
function diagnose(err){
  const msg=err?.message||String(err);
  if(err?.name==='NotFoundError')return 'No cable selected. Select the USB programming cable and retry.';
  if(err?.name==='SecurityError')return 'Serial permission was denied. Use Chrome or Edge on localhost and allow the cable.';
  if(/Unsupported WaveX firmware/i.test(msg))return msg+' Update using the official WaveX tool, then retry.';
  if(/open|busy|access denied/i.test(msg))return msg+' Close CHIRP, WaveX CPS and other serial tools.';
  if(/greeting|timed out|response|disconnected|refused|checksum/i.test(msg))return msg+' Check the cable, radio home screen, and firmware; retry.';
  return msg;
}
if(!serialApi||typeof serialApi.requestPort!=='function'){
  for(const id of radioButtons)$(id).disabled=true;
  report('USB reading is unavailable in this browser. Use desktop Chrome or Edge on localhost or HTTPS. Offline imports still work.');
}else{
  async function runRadio(mode){
    if(transfer)return;
    if(mode==='backup'&&!confirm('Read the entire 2 MiB radio memory to a private local binary file? It may contain personal settings and channel data. Keep the cable connected until finished. No radio writes.'))return;
    transfer=new AbortController();
    for(const id of radioButtons)$(id).disabled=true;
    $('cancelRadio').disabled=false;
    $('radioProgress').hidden=mode!=='backup';$('radioProgress').value=0;
    $('backupHash').textContent='';$('radioInfo').textContent='Identifying radio…';
    try{
      if(mode==='backup'&&(!globalThis.crypto?.subtle))throw Error('Secure browser hashing is unavailable. Open the app on localhost or HTTPS.');
      report('Select your UV-32 USB programming cable…');
      const port=await serialApi.requestPort();
      const result=await WaveXSerial.readPort(port,report,{mode,signal:transfer.signal,onInfo:showInfo,onProgress:(done,total)=>{$('radioProgress').max=total;$('radioProgress').value=done;}});
      if(transfer.signal.aborted)throw Error('Operation cancelled.');
      if(mode==='identify'){
        showInfo(result);report('Connection successful. Firmware and memory identified; serial port closed.');return;
      }
      if(mode==='backup'){
        if(!(result.bytes instanceof Uint8Array)||result.bytes.length!==WaveXBackup.SIZE)throw Error('Incomplete backup; nothing downloaded.');
        report('Verifying backup SHA-256…');
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',result.bytes)),b=>b.toString(16).padStart(2,'0')).join('');
        if(transfer.signal.aborted)throw Error('Operation cancelled.');
        const filename='wavex-uv32-memory-'+new Date().toISOString().replace(/[:.]/g,'-')+'.bin';
        download(filename,result.bytes,'application/octet-stream');
        $('backupHash').textContent='SHA-256: '+hash;
        report('2 MiB backup download requested. All blocks passed CRC checks; serial port closed. Verify the saved file and keep it private.');return;
      }
      const next=normalize(result);
      if(project.channels.length&&!confirm('Radio read succeeded. Replace the current offline workspace? Save JSON first to keep it.')){
        report('Read complete; existing workspace retained.');return;
      }
      project=next;close();persist();render();
      report('Read '+project.channels.length+' channels from WaveX '+project.firmwareVersion+'. Serial port closed. Save JSON to keep an offline copy.');
    }catch(err){
      report('Read failed: '+diagnose(err)+' Existing workspace retained.');
    }finally{
      transfer=null;for(const id of radioButtons)$(id).disabled=false;$('cancelRadio').disabled=true;
    }
  }
  $('readRadio').onclick=()=>runRadio('channels');
  $('identifyRadio').onclick=()=>runRadio('identify');
  $('backupRadio').onclick=()=>runRadio('backup');
  $('cancelRadio').onclick=()=>{if(transfer){transfer.abort();report('Cancelling; waiting for serial cleanup…');}};
}
try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(saved)project=normalize(saved);}catch(e){status('Could not restore local workspace; open a saved JSON project.');}
render();
