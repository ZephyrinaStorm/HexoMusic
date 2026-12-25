import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Client,Events,GatewayIntentBits as I,PermissionFlagsBits as P} from 'discord.js';
import {commands,categories,registration} from './command-registry.js';
import {enableGlobalRegistration} from './global-registration.js';
import {Lavalink,sourcePolicy} from './src/node.js';
import {Store} from './src/store.js';
import {Engine} from './src/engine.js';
import {playerPanel} from './src/ui.js';
import {createHandlers} from './src/handlers.js';
const here=path.dirname(fileURLToPath(import.meta.url));
const client=new Client({intents:[I.Guilds,I.GuildVoiceStates]});
const store=new Store();
const node=new Lavalink();
const policy=sourcePolicy();
const timers=new Map();
const sendVoice=(g,channel)=>{const guild=client.guilds.cache.get(g);if(guild)guild.shard.send({op:4,d:{guild_id:g,channel_id:channel,self_mute:false,self_deaf:true}});};
const engine=new Engine(node,store,policy,{sendVoice,changed:(v,announce=false)=>schedule(v,announce),disconnect:(g,v)=>{clearTimeout(timers.get(g));timers.delete(g);v.panel?.edit({components:[]}).catch(()=>{});}});
async function onPanel(v,msg){if(v.panel&&v.panel.id!==msg.id)await v.panel.edit({components:[]}).catch(()=>{});v.panel=msg;}
function schedule(v,announce=false){
 if(engine.players.get(v.g)!==v)return;
 v.announcePending||=announce;
 if(timers.has(v.g))return;
 const timer=setTimeout(async()=>{
  timers.delete(v.g);if(engine.players.get(v.g)!==v)return;
  const cfg=store.config(v.g),newPanel=v.announcePending;v.announcePending=false;
  if(v.panel){try{await v.panel.edit(playerPanel(v,engine));return;}catch{v.panel=null;}}
  if(newPanel&&cfg.announce&&v.current){
   const guild=client.guilds.cache.get(v.g),ch=await guild?.channels.fetch(cfg.playerchannel||v.textChannel).catch(()=>null);
   if(!ch?.isSendable?.()||!ch.permissionsFor(guild.members.me)?.has([P.ViewChannel,P.SendMessages,P.EmbedLinks]))return;
   const message=await ch.send(playerPanel(v,engine)).catch(()=>null);
   if(message&&engine.players.get(v.g)===v)await onPanel(v,message);else if(message)await message.edit({components:[]}).catch(()=>{});
  }
 },750);timer.unref?.();timers.set(v.g,timer);
}
const handlers=createHandlers({engine,store,node,client,policy,onPanel});
client.on(Events.InteractionCreate,handlers.handle);
client.once(Events.ClientReady,c=>{console.log('Hexo Music V2.0.1 online');node.connect(c.user.id);});
enableGlobalRegistration(client,registration);
client.on(Events.Raw,packet=>{
 const d=packet.d;if(!d?.guild_id)return;
 if(packet.t==='VOICE_STATE_UPDATE'&&d.user_id===client.user?.id)engine.voiceState(d.guild_id,d).catch(()=>{});
 else if(packet.t==='VOICE_SERVER_UPDATE')engine.voiceServer(d.guild_id,d).catch(()=>{});
});
client.on(Events.GuildDelete,g=>{engine.leave(g.id).catch(()=>{});});
const tick=setInterval(()=>{engine.idle().catch(()=>{});for(const v of engine.players.values())if(v.panel&&v.current)schedule(v);},15000);tick.unref();
const app=express();app.disable('x-powered-by');
app.use((req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','strict-origin-when-cross-origin');next();});
app.get('/api/commands',(q,r)=>r.json(Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,v.map(x=>x.name)]))));
app.get('/api/info',(q,r)=>r.json({name:'Hexo Music',version:'2.0.1',commandCount:commands.length,clientId:client.user?.id||process.env.CLIENT_ID||'',support:process.env.SUPPORT_URL||'https://discord.gg/u8djrkuZja',online:client.isReady(),lavalink:node.ready}));
app.get('/healthz',(q,r)=>r.json({website:'ok',discord:client.isReady()?'online':'offline',lavalink:node.ready?'online':'offline'}));
app.use(express.static(path.join(here,'public'),{dotfiles:'deny'}));
const port=Number(process.env.PORT||3000);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port');
const server=app.listen(port,'0.0.0.0',()=>console.log('Website listening on '+port));
if(process.env.DISCORD_TOKEN)client.login(process.env.DISCORD_TOKEN).catch(e=>console.error('Discord login failed:',e.code||e.name));else console.log('Website only: set DISCORD_TOKEN to enable bot.');
let stopping=false;async function stop(){if(stopping)return;stopping=true;clearInterval(tick);for(const t of timers.values())clearTimeout(t);const timeout=setTimeout(()=>process.exit(0),5000);timeout.unref();await Promise.allSettled([...engine.players.keys()].map(g=>engine.leave(g)));node.close();client.destroy();server.close(()=>process.exit(0));}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
