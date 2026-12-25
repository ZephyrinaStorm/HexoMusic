import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Client,GatewayIntentBits,ApplicationCommand,Collection,ChannelType} from 'discord.js';
import {commands,categories,registration} from '../command-registry.js';
import {syncGlobalCommands} from '../global-registration.js';
import {Engine,ms,at,page} from '../src/engine.js';
import {sourcePolicy,Lavalink} from '../src/node.js';
import {Store,defaults,savedTrack} from '../src/store.js';
import {changeFilters} from '../src/filters.js';
import {playerPanel} from '../src/ui.js';
import {createHandlers} from '../src/handlers.js';
const G='123456789012345678',U='123456789012345679',C='123456789012345680';
const policy=sourcePolicy({});
const track=(id='a',length=180000)=>({encoded:'test-'+id,origin:'direct',info:{title:'Authorized test '+id,author:'Test',identifier:id,uri:'https://media.example/'+id+'.ogg',length,isSeekable:true,isStream:false},requester:U});
class Node extends EventEmitter{
 ready=true;stats={players:1,playingPlayers:1,uptime:6000};calls=[];
 async patch(g,b){this.calls.push([g,b]);return {};}
 async destroy(g){this.calls.push(['destroy',g]);}
 async load(){return {loadType:'playlist',data:{tracks:[track('a'),track('b')]}};}
 async request(){return {version:{semver:'4.2.0'},sourceManagers:['http']};}
}
function fixture(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hexo-music-test-')),store=new Store(path.join(root,'data.json')),node=new Node();
 store.setConfig(G,{...defaults,source:'auto',dj:'456',allowstreams:true});
 let engine;
 engine=new Engine(node,store,policy,{sendVoice(g,channel){if(channel)queueMicrotask(()=>{engine.voiceState(g,{channel_id:channel,session_id:'test-session'});engine.voiceServer(g,{token:'test-voice-token',endpoint:'test-endpoint'});});}});
 const voice={id:C,type:ChannelType.GuildVoice,permissionsFor:()=>({has:()=>true}),members:new Collection([[U,{id:U,user:{bot:false}}]])};
 const client={ws:{ping:42},user:{id:'123456789012345681'},guilds:{cache:new Map([[G,{}]])}};
 const mock=(name,options={},admin=true)=>{const i={guildId:G,channelId:C,guild:{members:{me:{}}},memberPermissions:{has:()=>admin},member:{voice:{channel:voice},roles:{cache:new Map()}},user:{id:U},options:{data:Object.entries(options).map(([name,value])=>({name,value}))},commandName:name,inGuild:()=>true,isChatInputCommand:()=>true,isButton:()=>false,isStringSelectMenu:()=>false,deferReply:async()=>{i.deferred=true;},editReply:async r=>{i.result=r;},fetchReply:async()=>({id:'demo'}),reply:async r=>{i.result=r;}};return i;};
 const handlers=createHandlers({engine,store,node,client,policy,onPanel:async()=>{}});
 return {root,store,node,engine,mock,handlers,cleanup:()=>fs.rmSync(root,{recursive:true,force:true})};
}
test('100 original global slash command definitions and all 40 legacy names',()=>{
 assert.equal(commands.length,100);assert.equal(new Set(commands.map(c=>c.name)).size,100);
 assert.deepEqual(Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,v.length])),{'Playback':20,'Queue':20,'Music Filters':20,'Playlists & Favorites':15,'Config':20,'Info':5});
 for(const n of 'play pause resume skip stop queue nowplaying volume loop shuffle remove clearqueue seek join leave bassboost nightcore vaporwave karaoke tremolo vibrato rotation lowpass equalizer resetfilters help ping botinfo invite nodeinfo djrole djclear musicchannel musicchannelclear defaultvolume maxqueue searchsource musicconfig resetmusic restrictmusic'.split(' '))assert(commands.some(x=>x.name===n),n);
 for(const c of registration()){assert.deepEqual(c.contexts,[0]);assert.deepEqual(c.integration_types,[0]);assert.match(c.name,/^[a-z0-9_-]{1,32}$/);assert(c.description.length<=100);let optional=false;for(const o of c.options){if(!o.required)optional=true;else assert(!optional);}}
});
test('global registry sync skips identical definitions and never passes a guild argument',async()=>{
 const defs=registration(),real=new Client({intents:[GatewayIntentBits.Guilds]}),remote=new Collection(defs.map((d,i)=>{const c=new ApplicationCommand(real,{...d,id:String(100000000000000000n+BigInt(i)),application_id:G,version:'1',nsfw:false});return [c.id,c];}));
 let calls=0;const client={application:{id:G,commands:{fetch:async()=>remote,set:async(...args)=>{assert.equal(args.length,1);calls++;return new Collection(args[0].map((x,i)=>[i,x]));}}}};
 assert.deepEqual(await syncGlobalCommands(client,defs,G),{count:100,changed:false});remote.clear();assert.deepEqual(await syncGlobalCommands(client,defs,G),{count:100,changed:true});assert.equal(calls,1);real.destroy();
});
test('no media host setup: public URL and title search delegated to node',()=>{
 assert.deepEqual(policy.identifier('https://media.example/a.ogg',defaults),['https://media.example/a.ogg']);
 assert.deepEqual(policy.identifier('https://another.example/audio.ogg',defaults),['https://another.example/audio.ogg']);
 assert.deepEqual(policy.identifier('http://media.example/a.ogg',defaults),['http://media.example/a.ogg']);
 for(const x of ['https://user:pw@media.example/a','https://127.0.0.1/test','http://localhost/audio','https://intranet.local/audio','file:/tmp/x','othersearch:query'])assert.throws(()=>policy.identifier(x,defaults));
 assert.deepEqual(policy.identifier('authorized test',defaults,['youtube']),['ytsearch:authorized test','ytmsearch:authorized test']);
 assert.deepEqual(policy.identifier('authorized test',defaults,['soundcloud']),['scsearch:authorized test']);
 assert.deepEqual(policy.identifier('authorized test',{source:'custom'},['http']).slice(0,1),['ytsearch:authorized test']);
 assert.deepEqual(sourcePolicy({LAVALINK_SEARCH_PREFIX:'mycatalog'}).identifier('authorized test',defaults,['http']),['mycatalog:authorized test']);
 assert(policy.trackAllowed({...track(),info:{uri:'https://another.example/track'}}));
});
test('title search tries node search choices and URL goes to node unchanged, no external fetch',async()=>{
 const f=fixture();try{
  f.node.request=async()=>({sourceManagers:['youtube','soundcloud']});const calls=[];
  f.node.load=async id=>{calls.push(id);return id.startsWith('ytsearch:')||id.startsWith('ytmsearch:')?{loadType:'empty'}:{loadType:'search',data:[track('match')]};};
  let t=await f.engine.load(G,'Test authorized title');assert.equal(t[0].info.identifier,'match');
  assert.deepEqual(calls,['ytsearch:Test authorized title','ytmsearch:Test authorized title','scsearch:Test authorized title']);calls.length=0;
  t=await f.engine.load(G,'https://another.example/song.ogg');assert.deepEqual(calls,['https://another.example/song.ogg']);assert.equal(t.length,1);
  const v=await f.engine.join(G,C,C);await f.engine.enqueue(v,t,U);assert(f.node.calls.some(([,b])=>b?.track?.encoded==='test-match'));
 }finally{f.cleanup();}
});
test('Lavalink requests use v4 and forward player voice data',async()=>{let req;const n=new Lavalink({LAVALINK_PASSWORD:'private-test'},{fetcher:async(...args)=>{req=args;return {ok:true,status:200,json:async()=>({})};}});n.session='abc';n.ready=true;await n.patch(G,{voice:{sessionId:'s',channelId:C,token:'x',endpoint:'e'}});assert.match(req[0],/^https:\/\/lavalinkv4.serenetia.com:443\/v4\/sessions\/abc\/players\//);assert.equal(req[1].method,'PATCH');assert.equal(JSON.parse(req[1].body).voice.channelId,C);});
test('voice handshake, enqueue, pause, seek, stale end event and queue transition',async()=>{const f=fixture();try{const v=await f.engine.join(G,C,C);assert(f.node.calls.some(([,p])=>p?.voice?.channelId===C));await f.engine.enqueue(v,[track('a'),track('b')],U);assert.equal(v.current.info.identifier,'a');assert.equal(v.q.length,1);const token=v.playId;await f.engine.pause(v,true);assert(v.paused);await f.engine.seek(v,10000);assert.equal(v.position,10000);await f.engine.end({guildId:G,reason:'finished',track:{userData:{hexoPlayId:'stale'}}});assert.equal(v.current.info.identifier,'a');await f.engine.end({guildId:G,reason:'finished',track:{userData:{hexoPlayId:token}}});assert.equal(v.current.info.identifier,'b');assert.equal(v.history.length,1);await f.engine.leave(G);assert(!f.engine.players.has(G));}finally{f.cleanup();}});
test('filters combine and reset; queue page and bounds',()=>{let f=changeFilters({},'bassboost',{});f=changeFilters(f,'nightcore',{});assert(f.equalizer&&f.timescale);f=changeFilters(f,'equalizer',{input:.2,band:8});assert(f.equalizer.some(x=>x.band===8));assert.deepEqual(changeFilters(f,'resetfilters',{}),{});assert.throws(()=>at([],1));assert.equal(page(Array.from({length:21}),3).items.length,1);});
test('saved metadata persists and guilds remain isolated',()=>{const f=fixture();try{f.store.user(G,U).favorites.push(savedTrack(track()));f.store.save();const again=new Store(f.store.file);assert.equal(again.user(G,U).favorites.length,1);assert.equal(again.user('other',U).favorites.length,0);}finally{f.cleanup();}});
test('interactive player contains two Discord-valid button rows and embed',async()=>{const f=fixture();try{const v=await f.engine.join(G,C,C);await f.engine.enqueue(v,[track()],U);const p=playerPanel(v,f.engine);assert.equal(p.embeds[0].toJSON().title,'Now playing');assert.equal(p.components.length,2);for(const row of p.components)assert.equal(row.toJSON().components.length,5);}finally{f.cleanup();}});
const opts={
 play:{input:'https://media.example/a.ogg'},playnext:{input:'https://media.example/a.ogg'},search:{input:'authorized'},volume:{input:50},seek:{input:5},forward:{seconds:5},rewind:{seconds:5},loop:{mode:'track'},queue:{page:1},remove:{position:1},move:{from:1,to:2},swap:{first:1,second:2},jump:{position:1},sortqueue:{by:'title'},removeuser:{user:U},removebelow:{seconds:30},removeabove:{seconds:300},equalizer:{input:.1,band:1},speed:{factor:1.1},pitch:{factor:1.1},rate:{factor:1.1},balance:{input:.2},filterpreset:{preset:'warm'},filtervolume:{factor:.8},playlistcreate:{name:'new'},playlistdelete:{name:'old'},playlistshow:{name:'old'},playlistadd:{name:'old',input:'https://media.example/a.ogg'},playlistremove:{name:'old',position:1},playlistplay:{name:'old'},playlistrename:{name:'old',newname:'renamed'},playlistclear:{name:'old'},playlistsave:{name:'new'},playlistmove:{name:'old',from:1,to:2},unfavorite:{position:1},djrole:{role:'456'},musicchannel:{channel:C},defaultvolume:{input:60},maxqueue:{input:70},searchsource:{input:'auto'},restrictmusic:{input:true},autoplay:{enabled:true},stay:{enabled:true},idletimeout:{seconds:60},maxduration:{seconds:300},allowstreams:{enabled:true},announce:{enabled:false},votethreshold:{percent:60},defaultloop:{mode:'track'},defaultfilter:{preset:'warm'},playerchannel:{channel:C}
};
test('all 100 commands respond successfully with embeds in isolated mock sessions',async()=>{
 for(const c of commands){const f=fixture();try{
   const v=await f.engine.join(G,C,C);await f.engine.enqueue(v,[track('a'),track('b'),track('c')],U);v.history=[track('previous')];
   const u=f.store.user(G,U);u.playlists=[{name:'old',tracks:[savedTrack(track('b')),savedTrack(track('c'))]}];u.favorites=[savedTrack(track('b'))];
   const i=f.mock(c.name,opts[c.name]||{});await f.handlers.handle(i);
   assert(i.result?.embeds?.length,c.name+' no response');const json=i.result.embeds[0].toJSON();assert.notEqual(json.title,'Unable to complete',c.name+': '+json.description);
   for(const row of i.result.components||[])row.toJSON();
 }finally{f.cleanup();}}
});
test('DJ permission denial, stale player and no cross-server operation',async()=>{const f=fixture();try{await f.engine.join(G,C,C);let c=f.store.config(G);c.restricted=true;f.store.setConfig(G,c);const i=f.mock('volume',{input:20},false);await f.handlers.handle(i);assert.match(i.result.embeds[0].toJSON().description,/DJ role/);
 const button=f.mock(null,{},false);button.isChatInputCommand=()=>false;button.isButton=()=>true;button.customId='hexomusic:expired:skip';await f.handlers.handle(button);assert.match(button.result.embeds[0].toJSON().description,/expired session/);
}finally{f.cleanup();}});
test('search menu selection checks owner and queues only selected approved track; live buttons change state',async()=>{
 const f=fixture();try{
  const v=await f.engine.join(G,C,C);await f.engine.enqueue(v,[track('first')],U);
  const search=f.mock('search',{input:'authorized'});await f.handlers.handle(search);const selectId=search.result.components[0].toJSON().components[0].custom_id;
  const selection=f.mock(null);selection.isChatInputCommand=()=>false;selection.isStringSelectMenu=()=>true;selection.customId=selectId;selection.values=['1'];await f.handlers.handle(selection);assert.equal(v.q[0].info.identifier,'b');
  const button=f.mock(null);button.isChatInputCommand=()=>false;button.isButton=()=>true;button.customId='hexomusic:'+v.id+':toggle';button.message={edit:async()=>{}};await f.handlers.handle(button);assert(v.paused);
  const second=f.mock(null);second.isChatInputCommand=()=>false;second.isStringSelectMenu=()=>true;second.customId=selectId;second.values=['0'];await f.handlers.handle(second);assert.match(second.result.embeds[0].toJSON().description,/expired/);
 }finally{f.cleanup();}
});
