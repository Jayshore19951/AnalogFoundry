(function(root){
  'use strict';
  const headers=['Location','Name','Frequency','Duplex','Offset','Tone','rToneFreq','cToneFreq','DtcsCode','DtcsPolarity','RxDtcsCode','CrossMode','Mode','TStep','Skip','Power','Comment','URCALL','RPT1CALL','RPT2CALL','DVCODE'];
  const powerWatts={'Low':'1W','Mid':'5W','High':'10W',"Radio's setting":'8W'};
  const crossNorm=s=>String(s||'Tone->Tone').replace(/None/g,'');
  const cell=v=>{const s=String(v??'');return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  function parse(s){
    s=s.replace(/^\uFEFF/,'');
    const rows=[];let row=[],field='',quoted=false,afterQuote=false;
    const endField=()=>{row.push(field);field='';afterQuote=false;};
    for(let i=0;i<s.length;i++){
      const c=s[i];
      if(quoted){if(c==='"'&&s[i+1]==='"'){field+='"';i++;}else if(c==='"'){quoted=false;afterQuote=true;}else field+=c;}
      else if(c===',')endField();
      else if(c==='\r'||c==='\n'){if(c==='\r'&&s[i+1]==='\n')i++;endField();rows.push(row);row=[];}
      else if(c==='"'&&!field&&!afterQuote)quoted=true;
      else if(afterQuote||c==='"')throw Error('Malformed CSV quotation.');
      else field+=c;
    }
    if(quoted)throw Error('Unclosed CSV quote.');
    if(field||row.length||afterQuote){endField();rows.push(row);}
    return rows;
  }
  function encode(channels){
    const rows=channels.map(c=>{
      const delta=Math.round((c.tx-c.rx)*1e6)/1e6;
      const duplex=c.rxOnly?'off':delta===0?'':Math.abs(delta)>70?'split':delta>0?'+':'-';
      const offset=c.rxOnly?0:duplex==='split'?c.tx:Math.abs(delta);
      const p=powerWatts[c.power]??c.power??'';
      if(p&&!/^\d+(?:\.\d+)?\s*[wW]$/.test(p))throw Error('Unsupported CSV power value at location '+c.location);
      const comment=[c.comment,c.zoneId!==undefined?'WaveX zone: '+c.zone:c.zone&&c.zone!=='Zone 1'?'Workspace zone: '+c.zone:'',c.rxToneFollowsRadio?'RX tone follows radio setting':'',c.power==="Radio's setting"?'Power follows radio setting':''].filter(Boolean).join(' | ');
      return [c.location,c.name,Number(c.rx).toFixed(6),duplex,Number(offset).toFixed(6),c.toneMode,c.txTone,c.rxTone,c.dtcs,c.polarity,c.rxDtcs,crossNorm(c.cross),c.mode,'5.00',c.skip?'S':'',p,comment,'','','',''];
    });
    return [headers,...rows].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
  }
  function decode(s){
    const rows=parse(s);if(!rows.length)throw Error('Empty CSV.');
    const h=rows.shift().map(x=>x.trim().toLowerCase());
    if(!h.includes('frequency')||!h.includes('name'))throw Error('Expected CHIRP Name and Frequency columns.');
    return rows.filter(r=>r.some(x=>x.trim())).map((r,i)=>{
      const get=(k,d='')=>r[h.indexOf(k.toLowerCase())]||d;
      const rx=Number(get('Frequency')),d=get('Duplex'),off=Number(get('Offset','0'));
      if(!['','+','-','off','split'].includes(d)||!Number.isFinite(off)||off<0)throw Error('Invalid duplex/offset at CSV row '+(i+2));
      const rawLocation=get('Location');
      return {location:rawLocation===''?undefined:Number(rawLocation),name:get('Name','Unnamed'),rx,tx:d==='split'?off:d==='+'?Math.round((rx+off)*1e6)/1e6:d==='-'?Math.round((rx-off)*1e6)/1e6:rx,rxOnly:d==='off',
        mode:get('Mode','FM'),toneMode:get('Tone'),txTone:Number(get('rToneFreq','88.5')),rxTone:Number(get('cToneFreq','88.5')),dtcs:get('DtcsCode','023').padStart(3,'0'),rxDtcs:get('RxDtcsCode','023').padStart(3,'0'),
        polarity:get('DtcsPolarity','NN'),cross:crossNorm(get('CrossMode','Tone->Tone')),power:get('Power','High'),skip:get('Skip')==='S',comment:get('Comment')};
    });
  }
  const api={encode,decode,parse,crossNorm};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.ChannelCSV=api;
})(typeof globalThis==='object'?globalThis:this);
