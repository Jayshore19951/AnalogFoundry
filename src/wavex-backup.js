/* Offline WaveX flash-format reader. No serial or flash operations.
 * Format reference (GPL upstream, protocol facts only): 
 * https://github.com/uv32-wavex/wavex-uv32/blob/0463390506746fd77958dd9b52572046c4eb5f50/chirp/wavex_uv32.py
 * This independent JavaScript parser does not incorporate the Python driver.
 */
(function (root) {
  'use strict';
  const SIZE = 0x200000, CHANNELS = 0x1f0000, ZONE_TABLE = 0x1f8000;
  const MODES = ['Auto', 'FM', 'NFM', 'AM', 'USB'];
  const POWERS = ["Radio's setting", 'Low', 'Mid', 'High'];
  const TONES = [67,69.3,71.9,74.4,77,79.7,82.5,85.4,88.5,91.5,94.8,97.4,100,103.5,107.2,110.9,114.8,118.8,123,127.3,131.8,136.5,141.3,146.2,151.4,156.7,159.8,162.2,165.5,167.9,171.3,173.8,177.3,179.9,183.5,186.2,189.9,192.8,196.6,199.5,203.5,206.5,210.7,218.1,225.7,229.1,233.6,241.8,250.3,254.1];
  function countSlots(header) {
    if (header.length < 16 || String.fromCharCode(...header.subarray(0,4)) !== 'CHXB')
      throw Error('No stored WaveX channel table (CHXB). Stock firmware and firmware-only/default-list images are not supported.');
    const count = new DataView(header.buffer, header.byteOffset, header.byteLength).getUint32(4,true);
    if (count < 1 || count > 1000) throw Error('Invalid WaveX channel count.');
    return count;
  }
  function decode(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.length !== SIZE) throw Error('Expected a complete 2 MiB WaveX memory backup (.bin).');
    const count=countSlots(bytes.subarray(CHANNELS,CHANNELS+16));
    return decodeTables(bytes.subarray(CHANNELS,CHANNELS+16+count*28),bytes.subarray(ZONE_TABLE,ZONE_TABLE+184));
  }
  // A live read contains only these two tables, never a fabricated full backup.
  function decodeTables(channelBytes,zoneBytes) {
    const count=countSlots(channelBytes);
    if(channelBytes.length!==16+count*28 || zoneBytes.length!==184)throw Error('Incomplete WaveX tables.');
    const zoneAt=channelBytes.length;
    const bytes=new Uint8Array(zoneAt+184);
    bytes.set(channelBytes);bytes.set(zoneBytes,zoneAt);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = (at, value) => [...value].every((c, i) => bytes[at+i] === c.charCodeAt(0));
    const nameAt = (at, size) => {
      const result = [];
      for (let i = 0; i < size; i++) {
        const b = bytes[at+i];
        if (b === 0 || b === 255) break;
        if (b < 32 || b > 126) throw Error('Invalid non-ASCII name in WaveX table.');
        result.push(String.fromCharCode(b));
      }
      return result.join('').trimEnd();
    };
    const hasZones = magic(zoneAt,'WXZN');
    if (!hasZones && !bytes.subarray(zoneAt,zoneAt+184).every(v=>v===255)) throw Error('Unrecognized WaveX zone table.');
    const zones = Array.from({length:15},(_,i)=>({id:i+1,name:hasZones?nameAt(zoneAt+4+12*i,12):''}));
    const label = id => id ? `${id}: ${zones[id-1].name || 'Unnamed zone'}` : 'Unassigned';
    const channels = [], warnings = [];
    const tone = (index, slot) => {
      if (index > TONES.length) throw Error(`Slot ${slot}: unsupported CTCSS index.`);
      return index ? TONES[index-1] : null;
    };
    for (let i=0;i<count;i++) {
      const at=16+i*28, slot=i+1;
      const freq=view.getUint32(at,true);
      if (freq===0 || freq===0xffffffff) continue;
      const shift=view.getInt32(at+4,true), packed=view.getUint16(at+10,true);
      const flags=bytes[at+13], zoneId=bytes[at+26]&15, mode=(bytes[at+27]>>2)&7;
      const rxOnly=Boolean(flags&2), rxOwn=Boolean(flags&8), txDcs=Boolean(flags&4), rxDcs=Boolean(flags&16);
      const rx=freq/100000, tx=rxOnly?rx:(freq+shift)/100000;
      if (!Number.isFinite(tx)||tx<=0||rx>9999||tx>9999) throw Error(`Slot ${slot}: invalid frequency.`);
      if (!MODES[mode]) throw Error(`Slot ${slot}: unsupported mode.`);
      if (view.getUint16(at+8,true)!==slot) warnings.push(`Slot ${slot}: stored number differs; physical slot retained.`);
      if ((bytes[at+26]&240)||(bytes[at+27]&224)||(flags&128)) warnings.push(`Slot ${slot}: reserved bits populated; not represented in editor.`);
      const code=(packed&511).toString(8).padStart(3,'0');
      const txCt=txDcs?null:tone(bytes[at+12],slot);
      const rxCt=rxOwn&&!rxDcs?tone(packed>>9,slot):null;
      const txKind=txDcs?'DTCS':txCt!==null?'Tone':'';
      const rxKind=rxOwn?(rxDcs?'DTCS':rxCt!==null?'Tone':''):(txDcs?'DTCS':'');
      const txPol=txDcs&&(flags&32)?'R':'N';
      const rxPol=rxKind==='DTCS'?(rxOwn?(flags&64?'R':'N'):txPol):'N';
      let toneMode='', cross='Tone->Tone';
      if (txKind==='Tone'&&!rxKind) toneMode='Tone';
      else if (txKind==='Tone'&&rxKind==='Tone'&&txCt===rxCt) toneMode='TSQL';
      else if (txKind==='DTCS'&&rxKind==='DTCS') toneMode='DTCS';
      else if (txKind||rxKind) {toneMode='Cross';cross=txKind+'->'+rxKind;}
      channels.push({location:slot,name:nameAt(at+14,12)||rx.toFixed(5),zone:label(zoneId),zoneId,
        rx,tx,rxOnly,mode:MODES[mode],power:POWERS[bytes[at+27]&3],skip:Boolean(flags&1),
        toneMode,cross,txTone:txCt??88.5,rxTone:rxCt??88.5,
        dtcs:txDcs?code:'023',rxDtcs:rxKind==='DTCS'?code:'023',polarity:txPol+rxPol,
        rxToneFollowsRadio:!rxOwn});
    }
    if (!channels.length) throw Error('No populated WaveX channels found.');
    return {version:1,profile:'WaveX UV-32 backup',channels,zones,slotCount:count,warnings};
  }
  const api={decode,decodeTables,countSlots,SIZE};
  if (typeof module==='object'&&module.exports) module.exports=api;
  else root.WaveXBackup=api;
})(typeof globalThis==='object'?globalThis:this);
