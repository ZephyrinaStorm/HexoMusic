import {randomUUID} from 'node:crypto';
import {presets} from './filters.js';
import {savedTrack,trackKey} from './store.js';
export const shuffle=q=>{for(let j=q.length-1;j>0;j--){let k=Math.floor(Math.random()*(j+1));[q[j],q[k]]=[q[k],q[j]];}return q;};
export const ms=t=>t?.info?.isStream?0:Number(t?.info?.length)||0;
export const duration=t=>{let s=Math.max(0,Math.floor(t/1000));let h=Math.floor(s/3600);return (h?h+':':'')+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
export function at(q,p){if(!Number.isInteger(p)||p<1||p>q.length)throw Error('Queue position is out of range.');return p-1;}
export function page(q,p=1,limit=10){const pages=Math.max(1,Math.ceil(q.length/limit));const current=Math.min(p,pages);return {items:q.slice((current-1)*limit,current*limit),start:(current-1)*limit,pages,current};}
export class Engine{
 constructor(node,store,policy,{sendVoice,changed=()=>{},members=()=>[],disconnect=()=>{}}={}){
  Object.assign(this,{node,store,policy,sendVoice,changed,members,disconnect});this.players=new Map();this.locks=new Map();
  node.on('update',d=>{const v=this.players.get(d.guildId);if(v){v.position=d.state.position;v.updated=Date.now();v.connected=d.state.connected;v.ping=d.state.ping;if(v.current&&v.connected&&v.position>0)v.started=true;}});
  node.on('event',d=>{if(d.type==='TrackEndEvent')this.serial(d.guildId,()=>this.end(d)).catch(e=>console.error('Track transition failed:',e.message));else if(['TrackStartEvent','TrackStuckEvent','TrackExceptionEvent','WebSocketClosedEvent'].includes(d.type))this.serial(d.guildId,()=>this.trackEvent(d)).catch(()=>{});});
  node.on('ready',resumed=>{if(!resumed){for(const [g,v] of this.players){this.players.delete(g);this.sendVoice?.(g,null);this.disconnect(g,v);}}});
 }
 serial(g,fn){const prev=this.locks.get(g)||Promise.resolve();const task=prev.catch(()=>{}).then(fn);this.locks.set(g,task);return task.finally(()=>{if(this.locks.get(g)===task)this.locks.delete(g);});}
 async join(g,channel,textChannel){
  if(!this.node.ready)throw Error('Lavalink is offline.');let v=this.players.get(g);
  if(v){if(v.channel!==channel)throw Error('Join Hexo’s voice channel first.');return v;}
  const cfg=this.store.config(g);
  v={id:randomUUID().slice(0,12),g,channel,textChannel,q:[],history:[],current:null,playId:null,voice:{},volume:cfg.volume,filters:structuredClone(presets[cfg.defaultfilter]||{}),loop:cfg.defaultloop,paused:false,position:0,updated:Date.now(),votes:new Set(),connected:false,lastActive:Date.now()};
  this.players.set(g,v);
  try{
   await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Discord voice handshake timed out.')),15000);v.voiceDone=()=>{clearTimeout(timeout);resolve();};v.voiceFail=e=>{clearTimeout(timeout);reject(e);};this.sendVoice(g,channel);});
   await this.node.patch(g,{volume:v.volume,filters:v.filters});
   return v;
  }catch(e){await this.leave(g);throw e;}
 }
 async voiceState(g,d){
  const v=this.players.get(g);if(!v)return;
  if(!d.channel_id){v.voiceFail?.(Error('Disconnected during voice handshake.'));this.players.delete(g);await this.node.destroy(g);this.disconnect(g,v);return;}
  v.channel=d.channel_id;v.voice.channelId=d.channel_id;v.voice.sessionId=d.session_id;await this.relay(v);
 }
 async voiceServer(g,d){const v=this.players.get(g);if(!v)return;v.voice.token=d.token;v.voice.endpoint=d.endpoint;await this.relay(v);}
 async relay(v){if(!v.voice.sessionId||!v.voice.token||!v.voice.endpoint||!v.voice.channelId)return;
  const sig=JSON.stringify(v.voice);if(sig===v.voiceSignature)return;v.voiceSignature=sig;
  try{await this.node.patch(v.g,{voice:{...v.voice}});v.voiceDone?.();v.voiceDone=null;v.voiceFail=null;}catch(e){v.voiceSignature=null;v.voiceFail?.(e);console.error('Voice relay failed:',e.message);}
 }
 async leave(g){const v=this.players.get(g);if(!v)return;this.players.delete(g);v.voiceFail?.(Error('Session closed.'));this.sendVoice?.(g,null);await this.node.destroy(g);this.disconnect(g,v);}
 allowed(t,cfg){return this.policy.trackAllowed(t)&&(!t.info.isStream||cfg.allowstreams)&&(!cfg.maxduration||ms(t)<=cfg.maxduration*1000);}
 async load(g,input,{many=false}={}){
  const cfg=this.store.config(g);
  // The Discord bot only calls its configured Lavalink node; it never looks up or downloads audio itself.
  let sources;
  if(!/^(https?:\/\/|www\.)/i.test(String(input).trim())){try{sources=(await (this.node.info?.()||this.node.request('/info'))).sourceManagers;}catch{}}
  const identifiers=this.policy.identifier(input,cfg,sources);
  let resultType='empty',filtered=false;
  for(const identifier of identifiers){
   const r=await this.node.load(identifier);
   resultType=r?.loadType||'empty';
   const raw=resultType==='track'?[r.data]:resultType==='playlist'?r.data?.tracks:resultType==='search'?r.data:[];
   if(!Array.isArray(raw)||!raw.length)continue;
   const accepted=raw.slice(0,500).filter(t=>t?.encoded&&t.info).map(t=>savedTrack({...t,origin:'lavalink'})).filter(t=>this.allowed(t,cfg));
   if(!accepted.length){filtered=true;continue;}
   return resultType==='search'?accepted.slice(0,many?25:1):accepted;
  }
  if(filtered)throw Error('Lavalink returned tracks but none met this server’s stream or duration settings.');
  if(resultType==='error')throw Error('Lavalink could not resolve this request. Check /nodeinfo and the node’s enabled sources.');
  throw Error('No results from Lavalink. Try another title or URL supported by your node.');

 }
 async enqueue(v,tracks,user,front=false){const cfg=this.store.config(v.g),allowed=tracks.filter(t=>this.allowed(t,cfg)).slice(0,Math.max(0,cfg.maxqueue-v.q.length)).map(t=>({...savedTrack(t),requester:user}));
  if(!allowed.length)throw Error('Queue full or tracks are no longer permitted.');
  if(front)v.q.unshift(...allowed);else v.q.push(...allowed);
  if(!v.current)await this.advance(v,{remember:false});this.changed(v);return allowed.length;
 }
 remember(v,t){if(t){v.history.unshift(t);if(v.history.length>100)v.history.pop();}}
 async start(v,t){const token=randomUUID();await this.node.patch(v.g,{track:{encoded:t.encoded,userData:{hexoPlayId:token}},position:0,paused:false});v.current=t;v.playId=token;v.started=false;v.lastError=null;v.position=0;v.updated=Date.now();v.paused=false;v.votes.clear();v.lastActive=Date.now();this.changed(v,true);}
 async advance(v,{remember=true,autoplay=false}={}){
  const old=v.current,q=[...v.q];if(autoplay&&!q.length&&this.store.config(v.g).autoplay){const available=[...v.history,old].filter(t=>t&&this.allowed(t,this.store.config(v.g)));if(available.length)q.push(available[Math.floor(Math.random()*available.length)]);}
  if(q.length){const t=q.shift();await this.start(v,t);v.q=q;}
  else {await this.node.patch(v.g,{track:{encoded:null},paused:false});v.current=null;v.playId=null;v.paused=false;v.position=0;v.lastActive=Date.now();v.votes.clear();}
  if(remember)this.remember(v,old);this.changed(v,true);
 }
 trackEvent(d){const v=this.players.get(d.guildId);if(!v||!v.current)return;if(d.type!=='WebSocketClosedEvent'&&d.track?.userData?.hexoPlayId!==v.playId)return;if(d.type==='TrackStartEvent'){v.started=true;v.lastError=null;}else {v.lastError=d.type==='WebSocketClosedEvent'?'Voice connection closed':d.type==='TrackStuckEvent'?'Track stalled':'Lavalink could not play the track';console.warn(d.type,d.guildId);}this.changed(v);}
 async end(d){const v=this.players.get(d.guildId);if(!v?.current||!['finished','loadFailed'].includes(d.reason))return;
  const token=d.track?.userData?.hexoPlayId;
  if(token!==v.playId)return; // Protect the next track from late duplicate events.
  if(d.reason==='finished'&&v.loop==='track'){await this.start(v,v.current);return;}
  if(d.reason==='finished'&&v.loop==='queue')v.q.push(v.current);
  await this.advance(v,{autoplay:d.reason==='finished'});
 }
 pos(v){return Math.min(ms(v.current),Math.max(0,v.position+(v.current&&!v.paused&&v.connected?Date.now()-v.updated:0)));}
 async seek(v,position){if(!v.current?.info.isSeekable||v.current.info.isStream)throw Error('This track cannot be seeked.');const p=Math.max(0,Math.min(ms(v.current)-1,position));await this.node.patch(v.g,{position:p});v.position=p;v.updated=Date.now();}
 async pause(v,value){if(!v.current)throw Error('Nothing is playing.');const pos=this.pos(v);await this.node.patch(v.g,{paused:value});v.paused=value;v.position=pos;v.updated=Date.now();}
 async stop(v){await this.node.patch(v.g,{track:{encoded:null},paused:false});this.remember(v,v.current);v.current=null;v.playId=null;v.q=[];v.position=0;v.paused=false;v.lastActive=Date.now();}
 async idle(){for(const [g,v] of this.players){let cfg=this.store.config(g);if(!cfg.stay&&!v.current&&Date.now()-v.lastActive>cfg.idletimeout*1000)await this.serial(g,()=>this.players.get(g)===v&&!v.current?this.leave(g):undefined);}}
}
