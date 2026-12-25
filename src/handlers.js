import {PermissionFlagsBits as P,ChannelType,AttachmentBuilder} from 'discord.js';
import {commands,byName,categories} from '../command-registry.js';
import {defaults,trackKey,trackName,savedTrack} from './store.js';
import {changeFilters} from './filters.js';
import {at,ms,duration,shuffle} from './engine.js';
import {embed,listing,playerPanel,clean,trackLine,searchPanel} from './ui.js';
import {randomUUID} from 'node:crypto';
const sum=q=>q.reduce((a,t)=>a+ms(t),0);
const readOnly=new Set(['queue','nowplaying','player','history','queuestats','queuelength','queuefirst','queuelast','filters','queueexport']);
const info=new Set(categories.Info.map(c=>c.name));
const library=new Set(categories['Playlists & Favorites'].map(c=>c.name));
const config=new Set(categories.Config.map(c=>c.name));
const filters=new Set(categories['Music Filters'].map(c=>c.name));
const joinable=new Set(['play','playnext','join','playlistplay','playfavorites']);
const ok=(title,description)=>({embeds:[embed(title,description)]});
export function createHandlers({engine,store,node,client,policy,onPanel}){
 const searches=new Map();
 const admin=i=>i.memberPermissions?.has(P.ManageGuild);
 const dj=(i,cfg)=>admin(i)||!!(cfg.dj&&i.member?.roles?.cache?.has(cfg.dj));
 const voice=i=>i.member?.voice?.channel;
 const requireAdmin=i=>{if(!admin(i))throw Error('Manage Server permission required.');};
 function guard(i,n,v,{read=false}={}){
  const cfg=store.config(i.guildId);if(cfg.channel&&i.channelId!==cfg.channel&&!admin(i))throw Error('Use the configured music text channel.');
  const ch=voice(i);if(!ch)throw Error('Join a voice channel first.');if(v&&v.channel!==ch.id)throw Error('Join Hexo’s voice channel first.');
  if(!read&&cfg.restricted&&!dj(i,cfg)&&n!=='voteskip')throw Error('DJ role required for playback controls.');
  if(!read&&!node.ready)throw Error('Lavalink is offline.');
  return ch;
 }
 async function ensure(i,n,v){const ch=guard(i,n,v);if(v)return v;if(!joinable.has(n))throw Error('No active session. Use /join or /play.');if(ch.type!==ChannelType.GuildVoice)throw Error('Use a standard voice channel.');if(!ch.permissionsFor(i.guild.members.me)?.has([P.ViewChannel,P.Connect,P.Speak]))throw Error('Hexo requires View Channel, Connect and Speak.');return engine.join(i.guildId,ch.id,i.channelId);}
 function opt(i){const out={};for(const x of i.options?.data||[])out[x.name]=x.value;return out;}
 function cfgText(c){return Object.entries(c).map(([k,v])=>'**'+k+'**: '+(v==null?'Not set':String(v))).join('\n');}
 async function configure(i,n,o){
  requireAdmin(i);let c=store.config(i.guildId);
  switch(n){
   case 'musicconfig':return ok('Music configuration',cfgText(c));
   case 'djrole':if(o.role===i.guildId)throw Error('Choose a role other than @everyone.');c.dj=o.role;break;
   case 'djclear':c.dj=null;c.restricted=false;break;
   case 'musicchannel':c.channel=o.channel;break;
   case 'musicchannelclear':c.channel=null;break;
   case 'defaultvolume':c.volume=o.input;break;
   case 'maxqueue':c.maxqueue=o.input;break;
   case 'searchsource':if(o.input==='custom'&&!policy.customPrefix)throw Error('Custom prefix is not configured; use auto.');c.source=o.input;break;
   case 'resetmusic':c={...defaults};break;
   case 'restrictmusic':if(o.input&&!c.dj)throw Error('Set /djrole first.');c.restricted=o.input;break;
   case 'autoplay':case 'stay':case 'announce':case 'allowstreams':c[n]=o.enabled;break;
   case 'idletimeout':case 'maxduration':c[n]=o.seconds;break;
   case 'votethreshold':c[n]=o.percent;break;
   case 'defaultloop':c[n]=o.mode;break;
   case 'defaultfilter':c[n]=o.preset;break;
   case 'playerchannel':c[n]=o.channel||null;break;
   default:throw Error('Unknown config');
  }
  store.setConfig(i.guildId,c);return ok('Settings saved','Updated **'+n+'**. Defaults apply to new sessions; playback limits apply to new queue additions.');
 }
 async function information(i,n,o){
  switch(n){
   case 'help':{const groups=o.category?[o.category]:Object.keys(categories);return ok('Hexo Music • 100 commands',groups.map(g=>'**'+g+' ('+categories[g].length+')**\n'+categories[g].map(c=>'/'+c.name).join(' • ')).join('\n\n')+'\n\nUse /help category: to filter.');}
   case 'ping':return ok('Latency','Discord gateway: **'+client.ws.ping+' ms**\nLavalink: '+(node.ready?'Connected':'Offline')+'\nVoice ping: '+(engine.players.get(i.guildId)?.ping??'Unavailable'));
   case 'botinfo':return ok('Hexo Music V2.0.1','100 global commands • '+client.guilds.cache.size+' servers\n'+engine.players.size+' active voice sessions\nLavalink V4 • Embedded player • Private playlists');
   case 'invite':return ok('Invite Hexo Music','[Add to your server](https://discord.com/oauth2/authorize?client_id='+client.user.id+'&permissions=3263488&integration_type=0&scope=bot+applications.commands)');
   case 'nodeinfo':{if(!node.ready)return ok('Lavalink','Node offline.');const d=await node.request('/info');const stats=node.stats;return ok('Lavalink node','Version: '+clean(d.version?.semver||'V4')+'\nSources: '+clean(d.sourceManagers?.join(', ')||'None',350)+'\nPlayers: '+(stats?.players??'Unknown')+'\nPlaying: '+(stats?.playingPlayers??'Unknown')+'\nUptime: '+(stats?duration(stats.uptime):'Unknown')+'\nSearch: '+policy.prefixes(store.config(i.guildId),d.sourceManagers).join(', '));}
  }
 }
 async function saved(i,n,o,v){
  const u=store.user(i.guildId,i.user.id),key=x=>String(x||'').trim().toLowerCase(),name=String(o.name||'').trim();
  const find=()=>{const p=u.playlists.find(p=>key(p.name)===key(name));if(!p)throw Error('Playlist not found.');return p;};
  const create=(name,tracks=[])=>{if(!name.trim()||name.length>40)throw Error('Enter a valid playlist name.');if(u.playlists.some(p=>key(p.name)===key(name)))throw Error('Playlist already exists.');if(u.playlists.length>=20)throw Error('Maximum 20 playlists per server member.');u.playlists.push({name:name.trim(),tracks:tracks.slice(0,100).map(savedTrack)});};
  switch(n){
   case 'playlistlist':return ok('Your playlists',u.playlists.map(p=>'**'+clean(p.name)+'** — '+p.tracks.length+' tracks').join('\n')||'No saved playlists. Use /playlistcreate.');
   case 'playlistshow':return {embeds:[listing(clean(name),find().tracks,o.page)]};
   case 'favorites':return {embeds:[listing('Your favorites',u.favorites,o.page)]};
   case 'playlistcreate':create(name);break;
   case 'playlistdelete':{const p=find();u.playlists.splice(u.playlists.indexOf(p),1);break;}
   case 'playlistadd':{const p=find();if(p.tracks.length>=100)throw Error('Playlist is full (100 tracks).');const a=await engine.load(i.guildId,o.input);p.tracks.push(...a.slice(0,100-p.tracks.length));break;}
   case 'playlistremove':{const p=find();p.tracks.splice(at(p.tracks,o.position),1);break;}
   case 'playlistplay':case 'playfavorites':{const a=n==='playlistplay'?find().tracks:u.favorites;if(!a.length)throw Error('No saved tracks.');v=await ensure(i,n,v);const count=await engine.enqueue(v,a,i.user.id);return ok('Queued saved tracks',count+' tracks added.');}
   case 'playlistrename':{const p=find(),newname=String(o.newname).trim();if(!newname||u.playlists.some(x=>x!==p&&key(x.name)===key(newname)))throw Error('Choose a unique nonempty name.');p.name=newname;break;}
   case 'playlistclear':find().tracks=[];break;
   case 'playlistsave':guard(i,n,v,{read:true});if(!v?.current&&!v?.q.length)throw Error('No session tracks.');create(name,[v.current,...v.q].filter(Boolean));break;
   case 'playlistmove':{const p=find(),from=at(p.tracks,o.from),to=at(p.tracks,o.to);p.tracks.splice(to,0,p.tracks.splice(from,1)[0]);break;}
   case 'favorite':guard(i,n,v,{read:true});if(!v?.current)throw Error('Nothing playing.');if(u.favorites.some(t=>trackKey(t)===trackKey(v.current)))return ok('Already saved','This track is already a favorite.');if(u.favorites.length>=100)throw Error('Favorites are full.');u.favorites.push(savedTrack(v.current));break;
   case 'unfavorite':u.favorites.splice(at(u.favorites,o.position),1);break;
   default:throw Error('Unknown library command');
  }
  store.save();return ok('Library updated','Saved your changes.');
 }
 async function play(i,n,o,v){
  if(n==='search'){
   guard(i,n,v);const tracks=await engine.load(i.guildId,o.input,{many:true});const id=randomUUID().slice(0,16);
   for(const [key,s] of searches)if(s.expires<Date.now())searches.delete(key);
   if(searches.size>=500)throw Error('Search capacity reached; try again shortly.');
   searches.set(id,{guild:i.guildId,user:i.user.id,tracks,expires:Date.now()+120000});
   return searchPanel(id,tracks);
  }
  if(n==='play'||n==='playnext'){guard(i,n,v);const a=await engine.load(i.guildId,o.input);v=await ensure(i,n,v);const added=await engine.enqueue(v,a,i.user.id,n==='playnext');return ok(v.current?.requester===i.user.id&&v.current?.info.identifier===a[0]?.info.identifier?'Playback requested':'Added to queue','**'+added+' track(s)**\n'+trackLine(a[0])+'\nUse /player to view playback and voice status.');}
  if(n==='join'){await ensure(i,n,v);return ok('Connected','Joined your voice channel.');}
  if(!v)throw Error('No active music session. Use /join or /play.');
  guard(i,n,v,{read:readOnly.has(n)});
  const current=()=>{if(!v.current)throw Error('Nothing playing.');return v.current;};
  if(filters.has(n)){if(n==='filters')return ok('Active filters',Object.entries(v.filters).map(([k,x])=>'**'+k+'**: '+clean(JSON.stringify(x),350)).join('\n')||'None');const f=changeFilters(v.filters,n,o);await node.patch(v.g,{filters:f});v.filters=f;engine.changed(v);return ok('Filters updated',Object.keys(f).join(', ')||'All filters cleared.');}
  switch(n){
   case 'leave':await engine.leave(v.g);return ok('Disconnected','Session ended.');
   case 'pause':await engine.pause(v,true);break;
   case 'resume':await engine.pause(v,false);break;
   case 'skip':current();await engine.advance(v);break;
   case 'stop':await engine.stop(v);break;
   case 'nowplaying':case 'player':case 'refresh':return playerPanel(v,engine);
   case 'volume':await node.patch(v.g,{volume:o.input});v.volume=o.input;break;
   case 'seek':current();await engine.seek(v,o.input*1000);break;
   case 'forward':current();await engine.seek(v,engine.pos(v)+o.seconds*1000);break;
   case 'rewind':current();await engine.seek(v,engine.pos(v)-o.seconds*1000);break;
   case 'restart':case 'replay':await engine.start(v,current());break;
   case 'previous':{let t=v.history[0];if(!t)throw Error('No previous track.');if(v.current&&v.q.length>=store.config(v.g).maxqueue)throw Error('Queue is full.');const old=v.current;await engine.start(v,t);v.history.shift();if(old)v.q.unshift(old);break;}
   case 'loop':v.loop=o.mode||({off:'track',track:'queue',queue:'off'}[v.loop]);engine.changed(v);return ok('Loop mode',v.loop);
   case 'voteskip':{current();const members=voice(i).members.filter(m=>!m.user.bot);const threshold=Math.max(1,Math.ceil(members.size*store.config(v.g).votethreshold/100));for(const id of v.votes)if(!members.has(id))v.votes.delete(id);v.votes.add(i.user.id);if(v.votes.size>=threshold){await engine.advance(v);return ok('Vote passed','Skipped the current track.');}return ok('Skip vote',v.votes.size+' / '+threshold+' votes');}
   case 'queue':return {embeds:[listing('Queue',v.q,o.page)]};
   case 'shuffle':shuffle(v.q);break;
   case 'remove':v.q.splice(at(v.q,o.position),1);break;
   case 'clearqueue':v.q=[];break;
   case 'move':{const a=at(v.q,o.from),b=at(v.q,o.to);v.q.splice(b,0,v.q.splice(a,1)[0]);break;}
   case 'swap':{const a=at(v.q,o.first),b=at(v.q,o.second);[v.q[a],v.q[b]]=[v.q[b],v.q[a]];break;}
   case 'jump':{const a=at(v.q,o.position),old=v.current,t=v.q[a];await engine.start(v,t);v.q.splice(0,a+1);engine.remember(v,old);break;}
   case 'reverse':v.q.reverse();break;
   case 'sortqueue':v.q.sort((a,b)=>o.by==='duration'?ms(a)-ms(b):String(a.info[o.by]).localeCompare(String(b.info[o.by])));break;
   case 'dedupe':{const seen=new Set();v.q=v.q.filter(t=>{const k=trackKey(t);if(seen.has(k))return false;seen.add(k);return true;});break;}
   case 'queuestats':return ok('Queue stats',v.q.length+' upcoming tracks • '+duration(sum(v.q))+' finite duration\n'+new Set(v.q.map(t=>t.requester)).size+' unique requesters • '+v.q.filter(t=>t.info.isStream).length+' streams');
   case 'queuelength':return ok('Queue length',v.q.length+' tracks • '+duration(sum(v.q))+' (excluding live streams)');
   case 'history':return {embeds:[listing('Recent playback',v.history,o.page)]};
   case 'clearhistory':v.history=[];break;
   case 'queueexport':return {...ok('Queue export','Track metadata only; no audio or private URLs.'),files:[new AttachmentBuilder(Buffer.from(v.q.map((t,j)=>(j+1)+'. '+trackLine(t)).join('\n')||'Empty queue'),{name:'hexo-queue.txt'})]};
   case 'removeuser':v.q=v.q.filter(t=>t.requester!==o.user);break;
   case 'removebelow':v.q=v.q.filter(t=>t.info.isStream||ms(t)>=o.seconds*1000);break;
   case 'removeabove':v.q=v.q.filter(t=>t.info.isStream||ms(t)<=o.seconds*1000);break;
   case 'queuefirst':case 'queuelast':{const t=n==='queuefirst'?v.q[0]:v.q.at(-1);return ok(n==='queuefirst'?'Up next':'Last track',t?trackLine(t):'Queue empty.');}
   default:throw Error('Unknown command');
  }
  engine.changed(v);return ok('Player updated','**/'+n+'** completed.');
 }
 const pending=new Set();
 async function handle(i){
  if(!i.inGuild()||(!i.isChatInputCommand()&&!i.isButton()&&!i.isStringSelectMenu()))return;
  if(!i.isChatInputCommand()&&!i.customId.startsWith('hexomusic:')&&!i.customId.startsWith('hexosearch:'))return;
  const n=i.commandName,publicPanel=['player','nowplaying'].includes(n),isPanelButton=i.isButton(),isSearch=i.isStringSelectMenu();
  const ep=!publicPanel;let lock=false;
  try{
   await i.deferReply({flags:ep?64:undefined});
   if(pending.has(i.guildId))throw Error('Another command is running. Try again shortly.');pending.add(i.guildId);lock=true;
   const result=await engine.serial(i.guildId,async()=>{
    let v=engine.players.get(i.guildId),o=opt(i),action=n;
    if(isSearch){const id=i.customId.split(':')[1],s=searches.get(id);if(!s||s.guild!==i.guildId||s.user!==i.user.id||s.expires<Date.now())throw Error('Search expired or belongs to another user.');const t=s.tracks[Number(i.values[0])];if(!t)throw Error('Unknown selection.');v=await ensure(i,'play',v);await engine.enqueue(v,[t],i.user.id);searches.delete(id);return ok('Track queued',trackLine(t));}
    if(isPanelButton){const [,id,x]=i.customId.split(':');if(!v||v.id!==id)throw Error('This player belongs to an expired session.');action=x==='toggle'?(v.paused?'resume':'pause'):x==='voldown'||x==='volup'?'volume':x==='refresh'?'player':x;o.input=Math.max(0,Math.min(100,v.volume+(x==='voldown'?-10:10)));}
    if(info.has(action))return information(i,action,o);
    if(config.has(action))return configure(i,action,o);
    if(library.has(action))return saved(i,action,o,v);
    if(!byName.has(action))throw Error('Unknown command.');
    return play(i,action,o,v);
   });
   await i.editReply({...result,allowedMentions:{parse:[]}});
   if(publicPanel){const v=engine.players.get(i.guildId);if(v)await onPanel(v,await i.fetchReply());}
   else if(isPanelButton){const v=engine.players.get(i.guildId);if(v){await i.message.edit(playerPanel(v,engine)).catch(()=>{});}else{await i.message.edit({components:[]}).catch(()=>{});}}
  }catch(e){const result={embeds:[embed('Unable to complete',clean(e.message||'Unknown error',600),{error:true})],components:[],allowedMentions:{parse:[]}};if(i.deferred||i.replied)await i.editReply(result).catch(()=>{});else await i.reply({...result,flags:64}).catch(()=>{});}
  finally{if(lock)pending.delete(i.guildId);}
 }
 return {handle,play,saved,configure,information};
}
