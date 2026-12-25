import {EventEmitter} from 'node:events';
import {isIP} from 'node:net';
import WebSocket from 'ws';
export class Lavalink extends EventEmitter {
 constructor(env=process.env,{fetcher=fetch,Socket=WebSocket}={}) {
  super();this.env=env;this.fetcher=fetcher;this.Socket=Socket;
  const host=env.LAVALINK_HOST||'lavalinkv4.serenetia.com',port=env.LAVALINK_PORT||443,secure=env.LAVALINK_SECURE!=='false';
  if(!/^[a-zA-Z0-9.-]+$/.test(host)||!/^\d+$/.test(String(port))||Number(port)<1||Number(port)>65535)throw Error('Invalid Lavalink host or port');
  this.base=(secure?'https':'http')+'://'+host+':'+port+'/v4';
  this.wsURL=(secure?'wss':'ws')+'://'+host+':'+port+'/v4/websocket';
  this.password=env.LAVALINK_PASSWORD;this.ready=false;this.stats=null;this.session=null;this.stopped=false;this.infoCache=null;this.infoAt=0;
 }
 async request(path,method='GET',body){
  if(!this.password)throw Error('Set LAVALINK_PASSWORD first.');
  const r=await this.fetcher(this.base+path,{method,headers:{Authorization:this.password,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Lavalink HTTP '+r.status);
  return r.status===204?null:r.json();
 }
 patch(g,body){if(!this.ready||!this.session)throw Error('Lavalink is offline.');return this.request('/sessions/'+encodeURIComponent(this.session)+'/players/'+g,'PATCH',body);}
 async destroy(g){if(this.ready&&this.session)await this.request('/sessions/'+encodeURIComponent(this.session)+'/players/'+g,'DELETE').catch(()=>{});}
 async info(){if(this.infoCache&&Date.now()-this.infoAt<300000)return this.infoCache;const value=await this.request('/info');this.infoCache=value;this.infoAt=Date.now();return value;}
 load(identifier){if(!this.ready)throw Error('Lavalink is offline.');return this.request('/loadtracks?identifier='+encodeURIComponent(identifier));}
 connect(userId){this.userId=userId;if(!this.password){console.log('Lavalink disabled: set LAVALINK_PASSWORD');return;}if(this.stopped)return;
  const ws=new this.Socket(this.wsURL,{headers:{Authorization:this.password,'User-Id':userId,'Client-Name':'Hexo Music/2.0.1',...(this.session?{'Session-Id':this.session}:{})}});this.ws=ws;
  ws.on('error',()=>console.error('Lavalink websocket error'));
  ws.on('close',()=>{if(this.ws!==ws)return;this.ready=false;this.emit('offline');if(!this.stopped){clearTimeout(this.retry);this.retry=setTimeout(()=>this.connect(userId),5000);this.retry.unref?.();}});
  ws.on('message',async raw=>{try{
   const d=JSON.parse(raw);if(this.ws!==ws)return;
   if(d.op==='ready'){this.session=d.sessionId;this.infoCache=null;await this.request('/sessions/'+encodeURIComponent(this.session),'PATCH',{resuming:true,timeout:60});if(this.ws!==ws||ws.readyState!==1)return;this.ready=true;this.emit('ready',Boolean(d.resumed));console.log('Lavalink V4 ready');}
   else if(d.op==='stats'){this.stats=d;}
   else if(d.op==='playerUpdate')this.emit('update',d);
   else if(d.op==='event')this.emit('event',d);
  }catch(e){console.error('Lavalink message handling failed:',e.message);if(!this.ready)ws.close();}});
 }
 close(){this.stopped=true;this.ready=false;clearTimeout(this.retry);this.ws?.close();}
}
export const standardSearchPrefixes=['ytsearch','ytmsearch','scsearch'];
export function sourcePolicy(env=process.env){
 const custom=String(env.LAVALINK_SEARCH_PREFIX||env.LAVALINK_CATALOG_PREFIX||'').trim().replace(/:$/,'');
 const customPrefix=/^[a-z][a-z0-9_-]{1,30}$/i.test(custom)?custom:'';
 function allowedURL(value){
  try{
   const u=new URL(value),host=u.hostname.toLowerCase().replace(/\.$/,'');
   if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port||!host.includes('.')||isIP(host.replace(/^\[|\]$/g,'')))return false;
   if(/(?:^|\.)(localhost|local|internal|lan|home|test|onion|arpa)$/.test(host))return false;
   return true;
  }catch{return false;}
 }
 function prefixes(cfg={},sources){
  const chosen=standardSearchPrefixes.includes(cfg.source)?cfg.source:cfg.source==='custom'?customPrefix:'';
  const names=Array.isArray(sources)?sources.map(x=>String(x).toLowerCase()):null;
  const list=[];
  if(chosen)list.push(chosen);
  if(customPrefix)list.push(customPrefix);
  // Use reported Lavalink source managers to choose search prefixes. Plugins may advertise additional managers.
  if(!names||names.some(n=>n.includes('youtube')))list.push('ytsearch','ytmsearch');
  if(!names||names.some(n=>n.includes('soundcloud')))list.push('scsearch');
  // Some plugin builds omit their manager name from /info; Lavalink still decides whether it supports the prefix.
  if(!list.length)list.push(...standardSearchPrefixes);
  return [...new Set(list)];
 }
 function identifier(input,cfg={},sources){
  let value=String(input||'').trim();if(!value||value.length>1000)throw Error('Enter a track name or supported URL.');
  if(/^https?:\/\//i.test(value)){if(!allowedURL(value))throw Error('Use a public HTTP(S) audio URL without credentials or private addresses.');return [value];}
  if(/^www\./i.test(value)){value='https://'+value;if(!allowedURL(value))throw Error('Invalid public URL.');return [value];}
  // Do not accept raw Lavalink identifiers that could select a local-file or internal source manager.
  if(/^[a-z][a-z0-9+.-]*:/i.test(value)){const p=value.split(':')[0];if(![...standardSearchPrefixes,customPrefix].filter(Boolean).includes(p))throw Error('Unsupported identifier. Enter a song name or public URL.');if(!value.slice(p.length+1).trim())throw Error('Enter a song name after the search prefix.');return [value];}
  return prefixes(cfg,sources).map(p=>p+':'+value);
 }
 function trackAllowed(track){return typeof track?.encoded==='string'&&track.encoded.length>0&&track.encoded.length<=24000&&!!track.info;}
 return {allowedURL,identifier,trackAllowed,prefixes,customPrefix};
}
