import fs from 'node:fs';
import path from 'node:path';
export const defaults=Object.freeze({dj:null,channel:null,volume:80,maxqueue:100,source:'auto',restricted:false,autoplay:false,stay:false,idletimeout:180,maxduration:0,allowstreams:true,announce:true,votethreshold:60,defaultloop:'off',defaultfilter:'flat',playerchannel:null});
export class Store{
 constructor(file=process.env.DATA_FILE||'./music-data.json'){
  this.file=file;this.data={};
  if(fs.existsSync(file))this.data=JSON.parse(fs.readFileSync(file,'utf8'));
  else if(fs.existsSync('music-settings.json')){
   const legacy=JSON.parse(fs.readFileSync('music-settings.json','utf8'));
   for(const [id,cfg] of Object.entries(legacy))if(/^\d+$/.test(id))this.data[id]={config:{...cfg,source:'auto'},users:{}};
  }
 }
 guild(id){return this.data[id]??={config:{},users:{}};}
 config(id){const c={...defaults,...this.guild(id).config};if(['direct','catalog'].includes(c.source))c.source='auto';return c;}
 setConfig(id,cfg){this.guild(id).config=cfg;this.save();}
 user(g,u){const all=this.guild(g).users??={};if(!all[u]&&Object.keys(all).length>=2000)throw Error('Saved library user capacity reached.');return all[u]??={playlists:[],favorites:[]};}
 save(){fs.mkdirSync(path.dirname(path.resolve(this.file)),{recursive:true});fs.writeFileSync(this.file+'.tmp',JSON.stringify(this.data),{mode:0o600});fs.renameSync(this.file+'.tmp',this.file);}
}
export function trackKey(t){return t.info?.uri||t.info?.identifier||t.encoded;}
export function trackName(t){return String(t?.info?.title||'Unknown track').slice(0,120);}
export function savedTrack(t){const a=t.info||{};return {encoded:t.encoded,origin:t.origin,info:{identifier:String(a.identifier||'').slice(0,300),title:trackName(t),author:String(a.author||'Unknown').slice(0,100),length:Math.max(0,Number(a.length)||0),isStream:!!a.isStream,isSeekable:!!a.isSeekable,uri:typeof a.uri==='string'?a.uri.slice(0,2000):null,artworkUrl:typeof a.artworkUrl==='string'?a.artworkUrl.slice(0,2000):null}};}
