/* Experimental read-only WaveX link, independently implemented from the wire
 * format in the upstream WaveX CHIRP driver:
 * https://github.com/uv32-wavex/wavex-uv32/blob/0463390506746fd77958dd9b52572046c4eb5f50/chirp/wavex_uv32.py
 * H identity and external memory bounds also documented in the pinned firmware src/main.c.
 * Only H, V, bounded R, and Q are implemented. No erase/write/flash commands.
 */
(function(root){
  'use strict';
  const backup=typeof module==='object'&&module.exports?require('./wavex-backup'):root.WaveXBackup;
  const BACKUP_SIZE=0x200000;
  const CHAN=0x1f0000, ZONE=0x1f8000, MAX_CHANNEL_BYTES=16+1000*28;
  const ACK=6, NAK=21;
  const now=()=>performance.now();
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const equals=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  class Timeout extends Error {}
  function crc16(bytes){
    let c=0;
    for(const value of bytes){
      c^=value<<8;
      for(let bit=0;bit<8;bit++)c=((c<<1)^((c&0x8000)?0x1021:0))&65535;
    }
    return c;
  }
  function allowedRead(address,count,mode){
    return Number.isInteger(address)&&Number.isInteger(count)&&count>=1&&count<=256&&
      ((mode==='backup'&&address>=0&&address+count<=BACKUP_SIZE)||
       (address>=CHAN&&address+count<=CHAN+MAX_CHANNEL_BYTES)||
       (address>=ZONE&&address+count<=ZONE+184));
  }
  function frame(command,address=0,count=0,mode='channels'){
    if(!['H','V','R','Q'].includes(command))throw Error('Command prohibited by read-only adapter.');
    if(command==='R'?!allowedRead(address,count,mode):address!==0||count!==0)throw Error('Invalid or prohibited memory request.');
    const length=command==='R'?2:0;
    const out=new Uint8Array(10+length), v=new DataView(out.buffer);
    out.set([0x5a,0xa5,command.charCodeAt(0),address>>>16&255,address>>>8&255,address&255]);
    v.setUint16(6,length,false);
    if(length)v.setUint16(8,count,false);
    v.setUint16(8+length,crc16(out.subarray(2,8+length)),false);
    return out;
  }
  async function receiveAck(io,ms){
    const deadline=now()+ms;
    while(now()<deadline){
      const [v]=await io.take(1,Math.max(1,deadline-now()));
      if(v===ACK)return;
      if(v===NAK){const [reason]=await io.take(1,300);throw Error('WaveX refused command (reason '+String.fromCharCode(reason)+').');}
    }
    throw new Timeout('No response from radio.');
  }
  async function query(io,command,address=0,count=0,reply=0,timeout=1000,mode='channels'){
    await io.send(frame(command,address,count,mode));
    await receiveAck(io,timeout);
    return reply?io.take(reply,timeout):new Uint8Array();
  }
  async function readBlock(io,address,count,mode='channels'){
    const raw=await query(io,'R',address,count,count+2,1800,mode);
    const payload=raw.subarray(0,count);
    if(crc16(payload)!==(raw[count]<<8|raw[count+1]))throw Error('Read checksum mismatch; no data saved.');
    return payload;
  }
  function versionOf(reply){
    if(reply.length!==7||reply[5]!==0||reply[6]!==0||reply[0]<8||reply[0]>=30||reply[1]>=100)throw Error('WaveX version response was not recognized.');
    // Only the documented 9.0 through 9.4 layout is enabled. Do not guess on later versions.
    if(reply[0]!==9||reply[1]>4)throw Error('Unsupported WaveX firmware '+reply[0]+'.'+reply[1]+'. This preview supports 9.0–9.4.');
    return reply[0]+'.'+reply[1];
  }
  async function readRadio(io,progress=()=>{},options={}){
    const mode=options.mode||'channels';
    if(!['channels','backup','identify'].includes(mode))throw Error('Unsupported operation.');
    const check=()=>{if(options.signal?.aborted)throw Error('Operation cancelled.');};
    let greeted=false, result, failure;
    try{
      check();progress('Looking for WaveX radio…');
      let hello;
      for(let attempt=1;attempt<=12;attempt++){
        check();await io.quiet(300,3000);
        await io.send(new Uint8Array(2048).fill(255));
        await io.send(frame('H'));
        try{
          await receiveAck(io,1400);greeted=true;
          hello=await io.take(4,500);break;
        }catch(err){if(!(err instanceof Timeout))throw err;progress('Waiting for WaveX ('+attempt+'/12)…');}
      }
      if(!hello)throw Error('No complete WaveX greeting. Check cable and radio home screen.');
      await io.quiet(300,3000);
      const reply=await query(io,'V',0,0,7,1500);
      const version=versionOf(reply);
      const chipId=Array.from(hello.slice(0,3),b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
      const capacity=hello[2]>=16&&hello[2]<=24?2**hello[2]:null;
      const info={firmwareVersion:version,chipId,memoryBytes:capacity};
      options.onInfo?.(info);
      check();
      if(mode==='identify'){result=info;}
      else if(mode==='backup'){
        if(capacity!==BACKUP_SIZE)throw Error('Full backup requires a reported 2 MiB memory chip; detected '+(capacity??'unknown')+' bytes. Use the official WaveX backup tool for other sizes.');
        const bytes=new Uint8Array(BACKUP_SIZE);
        progress('Backing up memory: 0%');options.onProgress?.(0,BACKUP_SIZE);
        for(let at=0;at<BACKUP_SIZE;at+=256){
          check();bytes.set(await readBlock(io,at,256,'backup'),at);
          const done=at+256;
          if(done%16384===0||done===BACKUP_SIZE){
            options.onProgress?.(done,BACKUP_SIZE);
            progress('Backing up memory: '+Math.floor(100*done/BACKUP_SIZE)+'%');
          }
        }
        check();result={bytes,info};
      }else{
        progress('WaveX '+version+' detected; reading channel header…');
        const head=await readBlock(io,CHAN,16), count=backup.countSlots(head);
        const table=new Uint8Array(16+count*28);table.set(head);
        for(let at=16;at<table.length;at+=256){
          check();const size=Math.min(256,table.length-at);
          table.set(await readBlock(io,CHAN+at,size),at);
          progress('Reading channel table: '+Math.round(100*(at+size)/table.length)+'%');
        }
        progress('Reading zone names…');
        const zone=await readBlock(io,ZONE,184);
        if(!equals(head,await readBlock(io,CHAN,16)))throw Error('Channel header changed during transfer; retry.');
        const decoded=backup.decodeTables(table,zone);
        result={...decoded,profile:'WaveX UV-32 live read',firmwareVersion:version};
      }
      check();
    }catch(err){failure=err;}
    finally{
      if(greeted){
        try{await io.quiet(300,3000);await query(io,'Q',0,0,0,800);}
        catch(err){if(!failure)failure=Error('Read completed but radio did not acknowledge link exit. No data saved; disconnect and return to home screen.');}
      }
    }
    if(failure)throw failure;
    return result;
  }
  async function bounded(promise,ms,message){
    let timer;
    try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Timeout(message)),ms);})]);}
    finally{clearTimeout(timer);}
  }
  // One reader pump owns the Web Serial stream for the entire operation.
  // Bounded waits never start competing reads on the native stream.
  function webTransport(port){
    const reader=port.readable.getReader();
    let writer;
    try{writer=port.writable.getWriter();}
    catch(e){reader.releaseLock();throw e;}
    const queue=[];let stopped=false,fault=null;
    const pump=(async()=>{
      try{
        while(!stopped){
          const {value,done}=await reader.read();
          if(done){if(!stopped)fault=Error('Serial device disconnected.');break;}
          if(value){
            if(queue.length+value.length>65536)throw Error('Serial input overflow.');
            for(const b of value)queue.push(b);
          }
        }
      }catch(err){if(!stopped)fault=err;}
    })();
    const check=()=>{if(fault)throw fault;if(stopped)throw Error('Serial transport closed.');};
    return {
      async send(bytes){check();await bounded(writer.write(bytes),2500,'Serial send timed out.');},
      async take(count,ms){
        const deadline=now()+ms;
        while(queue.length<count){check();if(now()>=deadline)throw new Timeout('Timed out waiting for radio data.');await sleep(5);}
        check();return Uint8Array.from(queue.splice(0,count));
      },
      async quiet(quietMs,maxMs){
        const deadline=now()+maxMs;let last=now();queue.length=0;
        while(now()-last<quietMs){
          check();if(queue.length){queue.length=0;last=now();}
          if(now()>=deadline)throw new Timeout('Radio did not become quiet between commands.');
          await sleep(5);
        }
      },
      async close(){
        stopped=true;
        let failure;
        try{await bounded(reader.cancel(),1500,'Serial reader did not stop.');await bounded(pump,1500,'Serial reader did not finish.');}catch(err){failure=err;}
        try{reader.releaseLock();}catch(err){failure??=err;}
        try{await bounded(writer.abort(),1500,'Serial writer did not stop.');}catch(err){failure??=err;}
        try{writer.releaseLock();}catch(err){failure??=err;}
        if(failure)throw failure;
      }
    };
  }
  async function readPort(port,progress,options){
    let io,result,failure,opened=false;
    try{
      await port.open({baudRate:115200,dataBits:8,stopBits:1,parity:'none',flowControl:'none'});
      opened=true;
      io=webTransport(port);result=await readRadio(io,progress,options);
    }catch(err){failure=err;}
    finally{
      if(io)try{await io.close();}catch(err){failure??=err;}
      if(opened)try{await bounded(port.close(),2000,'Serial port did not close.');}catch(err){failure??=err;}
    }
    if(failure)throw failure;
    return result;
  }
  const api={frame,crc16,readRadio,readPort,Timeout};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.WaveXSerial=api;
})(typeof globalThis==='object'?globalThis:this);
