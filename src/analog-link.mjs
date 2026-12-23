// SPDX-License-Identifier: MIT
// CRC loop adapted from RadioFoundry core/fec/crc16.c (MIT, original notice in licenses/RadioFoundry.txt).
// WaveX/AF uses the non-inverted XMODEM remainder.
export function crc16(bytes) {
  let r = 0;
  for (const b of bytes) {
    r ^= b << 8;
    for (let i = 0; i < 8; ++i) r = ((r & 0x8000) ? (r << 1) ^ 0x1021 : r << 1) & 0xffff;
  }
  return r;
}
const CH_BASE = 0x1f0000, ZONE_BASE = 0x1f8000;
const TONES = [0,670,693,719,744,770,797,825,854,885,915,948,974,1000,1035,1072,1109,1148,1188,1230,1273,1318,1365,1413,1462,1514,1567,1598,1622,1655,1679,1713,1738,1773,1799,1835,1862,1899,1928,1966,1995,2035,2065,2107,2181,2257,2291,2336,2418,2503,2541];
export function frame(command, address=0, payload=new Uint8Array()) {
  if (!['H','V','Q','R'].includes(command)) throw Error('Read-only adapter: forbidden command');
  if (!(payload instanceof Uint8Array)) throw Error('Invalid payload');
  if (command === 'R') {
    const n=payload[0]*256+payload[1];
    if (payload.length!==2 || !Number.isInteger(address) || n<1 || n>256 ||
        !((address>=CH_BASE && address+n<=CH_BASE+16+28000) ||
          (address>=ZONE_BASE && address+n<=ZONE_BASE+184))) throw Error('Read outside channel/zone region');
  } else if (address!==0 || payload.length!==0) throw Error('Invalid control frame');
  const bytes=new Uint8Array(10+payload.length);
  bytes.set([0x5a,0xa5,command.charCodeAt(0),address>>>16,address>>>8,address,payload.length>>>8,payload.length]);
  bytes.set(payload,8);
  const crc=crc16(bytes.subarray(2,bytes.length-2));
  bytes.set([crc>>>8,crc],bytes.length-2);
  return bytes;
}
const ascii = b => new TextDecoder('utf-8').decode(b).split(/\x00|\uFFFD/)[0].trim();
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
export function channelCount(header) {
  if (header.length!==16) throw Error('Invalid channel header length');
  if (ascii(header.subarray(0,4))!=='CHXB') {
    if (header.every(b=>b===0xff)) return 0;
    throw Error('No recognized CHXB channel table. Built-in channels are not read by this adapter.');
  }
  const n=view(header).getUint32(4,true);
  if (n<1 || n>1000) throw Error('Invalid channel count');
  return n;
}
export function decodeChannels(header, records, zones) {
  const count=channelCount(header);
  if (records.length!==count*28) throw Error('Incomplete channel records');
  if (zones.length!==184) throw Error('Incomplete zone table');
  const hasZones=ascii(zones.subarray(0,4))==='WXZN';
  const d=view(records), channels=[], warnings=[];
  const dcsCode=n=>n.toString(8).padStart(3,'0');
  for(let i=0;i<count;i++){
    const p=i*28,f=d.getUint32(p,true),shift=d.getInt32(p+4,true);
    if(!f)continue;
    const num=d.getUint16(p+8,true),bits=d.getUint16(p+10,true),tone=records[p+12],flags=records[p+13],zone=records[p+26],mp=records[p+27];
    if(f+shift<=0||tone>50||zone>15||mp>>>2>4||f>1e8) throw Error('Unsupported record '+(i+1));
    const name=ascii(records.subarray(p+14,p+26))||'CH '+num;
    const txD=!!(flags&4), explicit=!!(flags&8), rxD=explicit&&!!(flags&16);
    if((txD||rxD)&&!(bits&511))throw Error("Invalid DCS code");
    const rxTone=explicit&&!rxD?(bits>>>9)&63:0;
    if(rxTone>50)throw Error('Invalid receive tone index');
    const txKind=txD?'DTCS':tone?'Tone':'None',rxKind=rxD?'DTCS':rxTone?'Tone':'None';
    let toneMode='',cross='Tone->Tone';
    if(!explicit&&(txD||tone)) warnings.push(name+': inherited channel squelch is not represented in CPS; TX tone preserved.');
    if(txKind==='Tone'&&rxKind==='None')toneMode='Tone';
    else if(txKind==='Tone'&&rxKind==='Tone'&&tone===rxTone)toneMode='TSQL';
    else if(txKind==='DTCS'&&rxKind==='DTCS')toneMode='DTCS';
    else if(txKind!=='None'||rxKind!=='None'){toneMode='Cross';cross=txKind+'->'+rxKind;}
    const m=mp>>>2, power=mp&3;
    if(!m)warnings.push(name+': inherited modulation represented as FM.');
    if(!power)warnings.push(name+': inherited power represented as High in editable workspace.');
    if(m===4)warnings.push(name+': USB mode is preserved in JSON but not editable by the existing CPS.');
    channels.push({name,zone:zone===0?'All channels':(hasZones&&ascii(zones.subarray(4+(zone-1)*12,4+zone*12)))||'Zone '+zone,
      rx:f/100000,tx:(f+shift)/100000,rxOnly:!!(flags&2)||m===3||m===4,mode:['FM','FM','NFM','AM','USB'][m],
      toneMode,txTone:TONES[tone]/10||88.5,rxTone:TONES[rxTone]/10||88.5,dtcs:txD?dcsCode(bits&511):"023",rxDtcs:rxD?dcsCode(bits&511):"023",
      polarity:(flags&32?'R':'N')+(flags&64?'R':'N'),power:['High','Low','Mid','High'][power],skip:!!(flags&1),cross,
      sourceSlot:i,sourceNumber:num,sourceFlags:flags,sourceModePower:mp});
  }
  return {version:1,profile:'UV-32-WaveX-9.3',channels,warnings};
}
export class ReadOnlyLink {
  constructor(port){this.port=port;this.queue=[];this.reader=null;this.writer=null;this.opened=false;}
  async connect(){
    await this.port.open({baudRate:115200,dataBits:8,stopBits:1,parity:'none',flowControl:'none'});
    this.opened=true;
    this.reader=this.port.readable.getReader();this.writer=this.port.writable.getWriter();
    await this.writer.write(new Uint8Array(32).fill(255));
    await new Promise(r=>setTimeout(r,250));
    const hello=await this.request('H',0,new Uint8Array(),4);
    const v=await this.request('V',0,new Uint8Array(),7);
    if(v[0]!==9||v[1]!==3||!(v[2]&1))throw Error('Only WaveX 9.3 and AF-UV 9.3 development firmware are supported');
    this.identity={version:v[0]+'.'+v[1],backend:v[5]===65&&v[6]===70?'AF-UV development':'WaveX',chip:[...hello.subarray(0,3)].map(n=>n.toString(16).padStart(2,'0')).join(' '),reportedChannels:v[3]+256*v[4]};
    return this.identity;
  }
  async exact(n){
    const deadline=Date.now()+3000;
    while(this.queue.length<n){
      const remain=deadline-Date.now();
      if(remain<=0)throw Error('Radio response timed out');
      let timer;
      const timeout=new Promise((_,rej)=>{timer=setTimeout(()=>rej(Error('Radio response timed out')),remain)});
      try{
        const {value,done}=await Promise.race([this.reader.read(),timeout]);
        if(done)throw Error('Radio disconnected');
        this.queue.push(...value);
      }finally{clearTimeout(timer);}
    }
    return Uint8Array.from(this.queue.splice(0,n));
  }
  async request(cmd,address,payload,n){
    await this.writer.write(frame(cmd,address,payload));
    const [status]=await this.exact(1);
    if(status===0x15){const [why]=await this.exact(1);throw Error('Radio rejected request: '+String.fromCharCode(why));}
    if(status!==0x06)throw Error('Unrecognized radio response');
    return this.exact(n);
  }
  async read(address,n){
    const result=await this.request('R',address,Uint8Array.from([n>>>8,n&255]),n+2);
    const data=result.subarray(0,n);
    if(crc16(data)!==((result[n]<<8)|result[n+1]))throw Error('Radio response CRC failed');
    return data;
  }
  async backup(progress=()=>{}){
    if(!this.identity)throw Error('Connect and identify first');
    const header=await this.read(CH_BASE,16), n=channelCount(header);
    const records=new Uint8Array(n*28);
    for(let off=0;off<records.length;off+=256){
      records.set(await this.read(CH_BASE+16+off,Math.min(256,records.length-off)),off);
      progress(Math.min(1,(off+256)/records.length));
    }
    const zones=await this.read(ZONE_BASE,184);
    const raw=new Uint8Array(header.length+records.length+zones.length);raw.set(header);raw.set(records,16);raw.set(zones,16+records.length);
    return {project:decodeChannels(header,records,zones),raw};
  }
  async close(graceful=false) {
    if(graceful&&this.identity)try{await this.request('Q',0,new Uint8Array(),0)}catch{}
    this.identity=null;
    if(this.reader){try{await this.reader.cancel()}catch{}try{this.reader.releaseLock()}catch{}}
    if(this.writer)try{this.writer.releaseLock()}catch{}
    if(this.opened)try{await this.port.close()}catch{}
    this.opened=false;
  }
}
