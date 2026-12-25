import {EventEmitter} from 'node:events';
import WebSocket from 'ws';
export class Lavalink extends EventEmitter {
 constructor(env=process.env,{fetcher=fetch,Socket=WebSocket}={}) {
  super();this.env=env;this.fetcher=fetcher;this.Socket=Socket;
  const host=env.LAVALINK_HOST||'lavalinkv4.serenetia.com',port=env.LAVALINK_PORT||443,secure=env.LAVALINK_SECURE!=='false';
  if(!/^[a-zA-Z0-9.-]+$/.test(host)||!/^\d+$/.test(String(port))||Number(port)<1||Number(port)>65535)throw Error('Invalid Lavalink host or port');
  this.base=(secure?'https':'http')+'://'+host+':'+port+'/v4';
  this.wsURL=(secure?'wss':'ws')+'://'+host+':'+port+'/v4/websocket';
  this.password=env.LAVALINK_PASSWORD;this.ready=false;this.stats=null;this.session=null;this.stopped=false;
 }
 async request(path,method='GET',body){
  if(!this.password)throw Error('Set LAVALINK_PASSWORD first.');
  const r=await this.fetcher(this.base+path,{method,headers:{Authorization:this.password,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Lavalink HTTP '+r.status);
  return r.status===204?null:r.json();
 }
 patch(g,body){if(!this.ready||!this.session)throw Error('Lavalink is offline.');return this.request('/sessions/'+encodeURIComponent(this.session)+'/players/'+g,'PATCH',body);}
 async destroy(g){if(this.ready&&this.session)await this.request('/sessions/'+encodeURIComponent(this.session)+'/players/'+g,'DELETE').catch(()=>{});}
 load(identifier){if(!this.ready)throw Error('Lavalink is offline.');return this.request('/loadtracks?identifier='+encodeURIComponent(identifier));}
 connect(userId){this.userId=userId;if(!this.password){console.log('Lavalink disabled: set LAVALINK_PASSWORD');return;}if(this.stopped)return;
  const ws=new this.Socket(this.wsURL,{headers:{Authorization:this.password,'User-Id':userId,'Client-Name':'Hexo Music/2.0.0',...(this.session?{'Session-Id':this.session}:{})}});this.ws=ws;
  ws.on('error',()=>console.error('Lavalink websocket error'));
  ws.on('close',()=>{if(this.ws!==ws)return;this.ready=false;this.emit('offline');if(!this.stopped){clearTimeout(this.retry);this.retry=setTimeout(()=>this.connect(userId),5000);this.retry.unref?.();}});
  ws.on('message',async raw=>{try{
   const d=JSON.parse(raw);if(this.ws!==ws)return;
   if(d.op==='ready'){this.session=d.sessionId;await this.request('/sessions/'+encodeURIComponent(this.session),'PATCH',{resuming:true,timeout:60});if(this.ws!==ws||ws.readyState!==1)return;this.ready=true;this.emit('ready',Boolean(d.resumed));console.log('Lavalink V4 ready');}
   else if(d.op==='stats'){this.stats=d;}
   else if(d.op==='playerUpdate')this.emit('update',d);
   else if(d.op==='event')this.emit('event',d);
  }catch(e){console.error('Lavalink message handling failed:',e.message);if(!this.ready)ws.close();}});
 }
 close(){this.stopped=true;this.ready=false;clearTimeout(this.retry);this.ws?.close();}
}
export function sourcePolicy(env=process.env){
 const hosts=new Set((env.LAVALINK_MEDIA_HOSTS||'').split(',').map(v=>v.trim().toLowerCase()).filter(Boolean));
 const prefix=env.LAVALINK_CATALOG_PREFIX||'';
 function allowedURL(value){try{let u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&hosts.has(u.hostname.toLowerCase());}catch{return false;}}
 function identifier(input,cfg){const value=String(input||'').trim();
  if(/^https?:\/\//i.test(value)){if(!allowedURL(value))throw Error('Audio URL must be HTTPS on a trusted media host configured by the bot owner.');return value;}
  if(/^[a-z][a-z0-9+.-]*:/i.test(value))throw Error('Unsupported identifier.');
  if(cfg.source==='catalog'&&/^[a-z][a-z0-9_-]{1,30}$/i.test(prefix)&&value)return prefix+':'+value;
  throw Error('Provide an authorized HTTPS audio URL, or configure your private catalog and select catalog mode.');
 }
 // Node results need a trusted URL; private catalog may also return an opaque identifier.
 function trackAllowed(track){return !!track?.encoded&&typeof track.encoded==='string'&&track.encoded.length<=24000&&
   (allowedURL(track.info?.uri)||(!track.info?.uri&&track.origin==='catalog'&&!!prefix));}
 return {allowedURL,identifier,trackAllowed,hasCatalog:/^[a-z][a-z0-9_-]{1,30}$/i.test(prefix),isCatalog:value=>!!prefix&&value.startsWith(prefix+':')};
}
