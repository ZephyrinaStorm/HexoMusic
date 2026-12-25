import {EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,StringSelectMenuBuilder,escapeMarkdown} from 'discord.js';
import {duration,ms,page} from './engine.js';
import {trackName} from './store.js';
export const color=0xab79ef;
export const clean=(value,len=150)=>escapeMarkdown(String(value??'').replace(/[\r\n]/g,' ').slice(0,len));
export const trackLine=t=>clean(trackName(t),95)+' · '+clean(t?.info?.author||'Unknown',45)+' · '+(t?.info?.isStream?'LIVE':duration(ms(t)));
export function embed(title,description='',options={}){
 const e=new EmbedBuilder().setColor(options.error?0xed5b75:color).setTitle(String(title).slice(0,256)).setDescription(String(description||'\u200b').slice(0,4096)).setFooter({text:'Hexo Music • Global player'}).setTimestamp();
 return e;
}
export function listing(title,q,p=1){const a=page(q,p);return embed(title,a.items.length?a.items.map((t,j)=>'**'+(a.start+j+1)+'.** '+trackLine(t)).join('\n')+'\n\nPage '+a.current+' / '+a.pages+' • '+q.length+' tracks':'No tracks.');}
const button=(id,label,style=ButtonStyle.Secondary)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
export function playerPanel(v,engine,{disabled=false}={}){
 const t=v.current,total=ms(t),pos=engine.pos(v),blocks=Math.round(total?pos/total*14:0);
 const bar='▰'.repeat(Math.min(14,Math.max(0,blocks)))+'▱'.repeat(14-Math.min(14,Math.max(0,blocks)));
 const e=embed(t?'Now playing':'Hexo Music player',t?'**'+clean(trackName(t),120)+'**\n'+clean(t.info.author,100)+'\n\n'+(t.info.isStream?'🔴 Live stream':bar+'\n`'+duration(pos)+' / '+duration(total)+'`'):'Queue is empty. Use /play with an authorized source.');
 e.addFields({name:'Playback',value:t?(v.paused?'⏸ Paused':v.lastError?'Playback issue':v.connected&&v.started?'▶ Playing':'Starting / connecting'):'Idle',inline:true},{name:'Volume',value:v.volume+'%',inline:true},{name:'Loop',value:v.loop,inline:true},{name:'Queue',value:v.q.length+' tracks • '+duration(v.q.reduce((a,x)=>a+ms(x),0)),inline:true},{name:'Voice',value:'<#'+v.channel+'>',inline:true},{name:'Filters',value:Object.keys(v.filters).join(', ').slice(0,200)||'None',inline:true});
 if(v.lastError)e.addFields({name:'Playback notice',value:v.lastError});
 if(t?.info?.artworkUrl&&engine.policy.allowedURL(t.info.artworkUrl))e.setThumbnail(t.info.artworkUrl);
 if(t?.requester)e.addFields({name:'Requested by',value:'<@'+t.requester+'>',inline:true});
 if(v.q.length)e.addFields({name:'Up next',value:v.q.slice(0,3).map((x,j)=>(j+1)+'. '+trackLine(x)).join('\n').slice(0,1024)});
 const id=n=>'hexomusic:'+v.id+':'+n;
 const rows=[new ActionRowBuilder().addComponents(button(id('previous'),'⏮ Previous'),button(id('toggle'),v.paused?'▶ Resume':'⏸ Pause',ButtonStyle.Primary),button(id('skip'),'⏭ Skip'),button(id('stop'),'⏹ Stop',ButtonStyle.Danger),button(id('loop'),'🔁 Loop')),
 new ActionRowBuilder().addComponents(button(id('voldown'),'− Volume'),button(id('volup'),'+ Volume'),button(id('shuffle'),'🔀 Shuffle'),button(id('queue'),'Queue'),button(id('refresh'),'Refresh'))];
 if(disabled)for(const r of rows)for(const c of r.components)c.setDisabled(true);
 return {embeds:[e],components:rows,allowedMentions:{parse:[]}};
}
export function searchPanel(id,tracks){const row=new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('hexosearch:'+id).setPlaceholder('Choose one track to queue').addOptions(tracks.map((t,j)=>({label:trackName(t).slice(0,100),description:String(t.info.author||'Unknown').slice(0,100),value:String(j)}))));return {embeds:[listing('Lavalink search results',tracks)],components:[row]};}
