import {ReadOnlyLink} from './analog-link.mjs';
const $=id=>document.getElementById(id);
let busy=false, result=null;
function update(){
  $('connect').disabled=busy||!$('confirm').checked||!navigator.serial;
  $('json').disabled=!result||busy;
  $('raw').disabled=!result||busy;
}
function download(name,value,type){
  const url=URL.createObjectURL(new Blob([value],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$('confirm').onchange=update;
if(!navigator.serial)$('state').textContent='Web Serial is unavailable. Open the hosted page using desktop Chrome or Edge.';
$('connect').onclick=async()=>{
  busy=true;result=null;update();$('rows').replaceChildren();$('summary').textContent='Reading…';$('warnings').textContent='';
  const progress=$('progress');progress.value=0;progress.hidden=false;
  let link;
  try {
    const port=await navigator.serial.requestPort();
    link=new ReadOnlyLink(port);
    $('state').textContent='Identifying radio…';
    const id=await link.connect();
    $('state').textContent=id.backend+' '+id.version+' · Reading custom channels…';
    result=await link.backup(p=>progress.value=p);
    for(const c of result.project.channels){
      const tr=document.createElement('tr');
      for(const value of [c.sourceNumber,c.name,c.rx.toFixed(5),c.rxOnly?'RX only':c.tx.toFixed(5),c.zone,c.mode]){
        const td=document.createElement('td');td.textContent=value;tr.append(td);
      }
      $('rows').append(tr);
    }
    $('summary').textContent=result.project.channels.length+' editable custom channels. The native radio reported '+id.reportedChannels+' channels, including any built-in channels.';
    $('warnings').textContent=result.project.warnings.join('\n');
    await link.close(true);link=null;
    $('state').textContent='Read completed; port closed. Save the raw backup first, then the editable project.';
    progress.value=1;
  } catch(e) {
    result=null;$('state').textContent='Read failed: '+e.message;$('summary').textContent='No successful backup was made.';
  } finally {if(link)await link.close();busy=false;progress.hidden=true;update();}
};
$('raw').onclick=()=>download('uv32-custom-channel-backup.bin',result.raw,'application/octet-stream');
$('json').onclick=()=>download('uv32-custom-channels.json',JSON.stringify(result.project,null,2),'application/json');
update();
