const eq=(bands,gain)=>bands.map(band=>({band,gain}));
const stereo=(leftToLeft,rightToRight,leftToRight=0,rightToLeft=0)=>({leftToLeft,rightToRight,leftToRight,rightToLeft});
export const presets={flat:{},warm:{equalizer:eq([0,1,2,3],.15)},bright:{equalizer:eq([10,11,12,13,14],.15)},nightcore:{timescale:{speed:1.2,pitch:1.2,rate:1}},vaporwave:{timescale:{speed:.85,pitch:.8,rate:1}},bass:{equalizer:eq([0,1,2,3,4],.25)}};
const toggles={bassboost:['equalizer',presets.bass.equalizer],nightcore:['timescale',presets.nightcore.timescale],vaporwave:['timescale',presets.vaporwave.timescale],karaoke:['karaoke',{level:1,monoLevel:1,filterBand:220,filterWidth:100}],tremolo:['tremolo',{frequency:4,depth:.5}],vibrato:['vibrato',{frequency:4,depth:.5}],rotation:['rotation',{rotationHz:.2}],lowpass:['lowPass',{smoothing:20}],softboost:['equalizer',[...eq([0,1,2],.15),...eq([11,12,13,14],.1)]],trebleboost:['equalizer',presets.bright.equalizer],mono:['channelMix',stereo(.5,.5,.5,.5)]};
export function changeFilters(before,name,o){
 const f=structuredClone(before);
 if(name==='resetfilters')return {};
 if(name==='filterpreset')return structuredClone(presets[o.preset]);
 if(toggles[name]){
  const [k,v]=toggles[name];if(JSON.stringify(f[k])===JSON.stringify(v))delete f[k];else f[k]=structuredClone(v);return f;
 }
 if(name==='equalizer'){const map=new Map((f.equalizer||[]).map(x=>[x.band,x.gain]));for(const band of o.band==null?Array.from({length:15},(_,j)=>j):[o.band])map.set(band,o.input);f.equalizer=[...map].sort((a,b)=>a[0]-b[0]).map(([band,gain])=>({band,gain}));}
 else if(['speed','pitch','rate'].includes(name))f.timescale={speed:1,pitch:1,rate:1,...f.timescale,[name]:o.factor};
 else if(name==='balance'){f.channelMix=stereo(o.input>0?1-o.input:1,o.input<0?1+o.input:1);}
 else if(name==='filtervolume')f.volume=o.factor;
 else throw Error('Unknown filter');
 return f;
}
