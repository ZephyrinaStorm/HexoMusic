import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('six branded pages, 100 website commands and safe website-only API',async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hexomusic-web-'));
 const sock=net.createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');const port=sock.address().port;await new Promise(r=>sock.close(r));
 const child=spawn(process.execPath,['index.js'],{env:{...process.env,DISCORD_TOKEN:'',LAVALINK_PASSWORD:'test-private-password',DATA_FILE:path.join(tmp,'data.json'),PORT:String(port)},stdio:['ignore','pipe','pipe']});
 let log='';child.stdout.on('data',c=>log+=c);child.stderr.on('data',c=>log+=c);
 const url='http://127.0.0.1:'+port;
 try{
  let info;for(let i=0;i<60;i++){try{info=await fetch(url+'/api/info').then(r=>r.json());break;}catch{await sleep(100);}}
  assert(info,log);assert.equal(info.commandCount,100);assert.equal(info.online,false);assert(!JSON.stringify(info).includes('test-private-password'));
  for(const page of ['index','botinfo','faq','support','tos','privacy-policy']){const r=await fetch(url+'/'+page+'.html');assert.equal(r.status,200);const html=await r.text();assert(html.includes('logo.png'));if(page==='botinfo')assert.equal((html.match(/data-command class=/g)||[]).length,100);}
  assert.equal((await fetch(url+'/.env')).status,404);assert.equal((await fetch(url+'/src/node.js')).status,404);assert.equal((await fetch(url+'/logo.png')).status,200);
  const cats=await fetch(url+'/api/commands').then(r=>r.json());assert.equal(Object.values(cats).flat().length,100);
 }finally{const exit=once(child,'exit');child.kill('SIGTERM');await Promise.race([exit,sleep(1500)]);if(child.exitCode===null)child.kill('SIGKILL');fs.rmSync(tmp,{recursive:true,force:true});}
});
