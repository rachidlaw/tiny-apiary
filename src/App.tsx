import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BEES, CRITTERS, ACCESSORIES, STICKERS, FLOWERS, DECOR, ZONES, HIVE_THEMES, RECIPES, PRESTIGE_TREE, QUEST_DEFS, VARIANTS, VARIANT_EMOJI, TRAITS, RARITY_COLOR, type Variant, type Rarity } from './data';
import { fmt, fmtInt, makeOwned, rollVariant, variantFromParents, stageOf, yieldOf, simulateOffline, prestigeGain, exportSave, importSave, type OwnedRec } from './engine';

interface Hive{ id:string; name:string; color:string; theme:string; zone:number; stickers:{sid:string;x:number;y:number;rot:number;scale:number}[] }
interface Patch{ id:string; flower:number; x:number; progress:number }
interface PlacedDecor{ id:string; decor:string; x:number }
interface Egg{ id:string; species:number; variant:Variant; hatchSec:number; parents:string }
interface Save{
 v:number; coins:number; honey:number; jelly:number; stardust:number; tokens:number; fluff:number;
 owned:OwnedRec[]; dexBees:number[]; dexCritters:number[]; accOwned:string[]; stickerOwned:string[]; decorOwned:string[];
 hives:Hive[]; patches:Patch[]; decorPlaced:PlacedDecor[]; zonesUnlocked:number[]; activeZone:number;
 pity:Record<string,number>; pantry:Record<string,number>; claimedQ:string[]; eggs:Egg[];
 helpers:{broom:number;collector:number;sprinkler:number;autoRecycle:boolean};
 prestige:Record<string,number>; migrations:number;
 weather:string; timeLock:string; fps:number; hudHidden:boolean;
 luckUntil:number; ambrosiaUntil:number; lastTick:number;
 stats:{packs:number;pets:number;crafted:number;totalCoins:number;totalHoney:number;hatched:number;bred:number;flowerCycles:number};
}
const LS='tiny-apiary-v1', LSB='tiny-apiary-backup-v1';
function cid(p:string){return p+Math.random().toString(36).slice(2,9)}
function starterSave():Save{
 const b1=makeOwned('bee',0,'Standard'); const b2=makeOwned('bee',3,'Pastel'); const b3=makeOwned('bee',7,'Standard'); b1.ageSec=2000;b2.ageSec=2000;b3.ageSec=2000;
 const c1=makeOwned('critter',0); c1.ageSec=30; c1.variant='Pastel';
 const c2=makeOwned('critter',21); c2.ageSec=400; c2.variant='Standard';
 const c3=makeOwned('critter',18); c3.ageSec=2000;
 return { v:1, coins:320, honey:45, jelly:4, stardust:12, tokens:0, fluff:25,
  owned:[b1,b2,b3,c1,c2,c3], dexBees:[0,3,7], dexCritters:[0,21,18],
  accOwned:['a0','a61'], stickerOwned:['s0','s1','s2'], decorOwned:['d0'],
  hives:[{id:'h1',name:'Sunbeam Hive',color:'#ffb340',theme:'Classic Wood',zone:0,stickers:[{sid:'s0',x:.3,y:.4,rot:-.2,scale:1}]}],
  patches:[{id:'p1',flower:0,x:.28,progress:35},{id:'p2',flower:1,x:.45,progress:60},{id:'p3',flower:4,x:.62,progress:15}],
  decorPlaced:[{id:'pd1',decor:'d0',x:.52}], zonesUnlocked:[0], activeZone:0,
  pity:{}, pantry:{}, claimedQ:[], eggs:[],
  helpers:{broom:0,collector:0,sprinkler:0,autoRecycle:false}, prestige:{}, migrations:0,
  weather:'Sunny Meadow', timeLock:'auto', fps:30, hudHidden:false, luckUntil:0, ambrosiaUntil:0, lastTick:Date.now(),
  stats:{packs:0,pets:0,crafted:0,totalCoins:0,totalHoney:0,hatched:0,bred:0,flowerCycles:0} };
}
function mergeSave(raw:any):Save{ const base=starterSave(); if(!raw||typeof raw!=='object')return base; const m={...base,...raw}; m.stats={...base.stats,...(raw.stats||{})}; m.helpers={...base.helpers,...(raw.helpers||{})}; return m as Save; }

function codexBonus(s:Save){ return 1+Math.min(2.4,(s.dexBees.length+s.dexCritters.length)*0.01); }
function decorAppeal(s:Save){ let a=0; for(const d of s.decorPlaced){const def=DECOR.find(x=>x.id===d.decor); a+=def?def.appeal:0;} return 1+Math.min(.5,a*0.005); }
function flowerBonus(s:Save){
 let hm=1,cm=1; for(const p of s.patches){const f=FLOWERS[p.flower]; if(f){hm+=(f.honeyMult-1)*.5; cm+=(f.coinMult-1)*.5;}}
 return {honey:Math.min(3,hm), coins:Math.min(3,cm), lavender:s.patches.some(p=>FLOWERS[p.flower]?.name.includes('Lavender')), moonbell:s.patches.some(p=>FLOWERS[p.flower]?.name.includes('Moonbell'))};
}
function computeRates(s:Save){
 const now=Date.now(); const fb=flowerBonus(s); const cb=codexBonus(s); const da=decorAppeal(s);
 const presCoin=1+(s.prestige['coins']||0)*0.5, presHoney=1+(s.prestige['honey']||0)*0.5;
 const amb=s.ambrosiaUntil>now?1.5:1;
 const weatherCoin=s.weather==='Blossom Breeze'?1.25:s.weather==='Rainbow After Rain'?1.1:1;
 const weatherHoney=s.weather==='Sunshower'?1.3:1;
 let coins=0,honey=0,otherBees=0,otherCrit=0;
 for(const o of s.owned){
   const y=yieldOf(o)*(o.joyUntil>now?2:1);
   const sameZone=o.zone===s.activeZone||o.fav;
   if(o.kind==='critter'){ const v=sameZone? y*cb*da*presCoin*fb.coins*weatherCoin*amb*((fb.lavender&&(CRITTERS[o.species]?.plan==='sheep'||CRITTERS[o.species]?.plan==='alpaca'))?2.5:1) : y*0.25*(1+(s.prestige['idle']||0)*0.15); coins+=v; if(!sameZone)otherCrit++; }
   else { const v=sameZone? y*cb*da*presHoney*fb.honey*weatherHoney*amb : y*0.25*(1+(s.prestige['idle']||0)*0.15); honey+=v; if(!sameZone)otherBees++; }
 }
 coins += s.helpers.collector*0.8 + s.helpers.broom*0.3;
 return {coins:coins*0.12,honey:honey*0.12,otherBees,otherCrit,fb,cb}; // base-tick tuning: packs cost ~100s of early seconds, multipliers compound late
}
let tickN=0;
function tickSave(prev:Save):Save{
 tickN++; const now=Date.now(); const r=computeRates(prev);
 const s:Save={...prev, owned:prev.owned.map(o=>({...o, ageSec:o.ageSec+(o.joyUntil>now?3:1)})), stats:{...prev.stats}, helpers:{...prev.helpers}, patches:prev.patches.map(p=>({...p})), eggs:prev.eggs.map(e=>({...e,hatchSec:Math.max(0,e.hatchSec-1)})), lastTick:now};
 s.honey+=r.honey; s.coins+=r.coins; s.stats.totalCoins+=r.coins; s.stats.totalHoney+=r.honey;
 if(s.helpers.broom>0) s.fluff+=s.helpers.broom*0.15;
 const speed=(s.helpers.sprinkler>0?2:1);
 for(const p of s.patches){ const f=FLOWERS[p.flower]; p.progress+=speed*(0.4+s.owned.filter(o=>o.kind==='bee').length*0.05); if(p.progress>=100){p.progress=0; s.stats.flowerCycles++; s.honey+=f?f.honeyMult*6:6; s.fluff+=1;} }
 if(s.helpers.autoRecycle && tickN%30===0){
   const counts:Record<string,number>={}; for(const o of s.owned) counts[o.kind+o.species]=(counts[o.kind+o.species]||0)+1;
   const dup=s.owned.find(o=>counts[o.kind+o.species]>3 && (o.kind==='bee'?BEES[o.species]?.rarity:CRITTERS[o.species]?.rarity)==='Common');
   if(dup){ s.owned=s.owned.filter(o=>o.uid!==dup.uid); s.jelly+=2; s.stardust+=1; }
 }
 return s;
}
function loadInitial():{save:Save;report:any|null}{
 try{
  const raw=localStorage.getItem(LS); if(!raw) return {save:starterSave(),report:null};
  const save=mergeSave(JSON.parse(raw));
  const secs=(Date.now()-(save.lastTick||Date.now()))/1000;
  if(secs>90){ const r=computeRates(save); const off=simulateOffline({seconds:secs,coinsPerSec:r.coins,honeyPerSec:r.honey,ownedCount:save.owned.length,beeCount:save.owned.filter(o=>o.kind==='bee').length,growthPerSec:0,flowerCycles:save.patches.length,idleBonus:(save.prestige['idle']||0)*0.08});
    save.coins+=off.coins; save.honey+=off.honey; save.fluff+=off.fluff; save.stats.totalCoins+=off.coins; save.stats.totalHoney+=off.honey;
    save.owned=save.owned.map(o=>({...o,ageSec:o.ageSec+off.growthSec}));
    save.patches=save.patches.map(p=>({...p,progress:(p.progress+off.seconds/24)%100}));
    save.stats.flowerCycles+=off.flowerCycles; save.honey+=off.flowerCycles*6;
    save.lastTick=Date.now();
    return {save,report:{...off,flavor:save.patches[0]?FLOWERS[save.patches[0].flower]?.flavor:'Clover Honey'}};
  }
  return {save,report:null};
 }catch{ return {save:starterSave(),report:null}; }
}

interface Agent{x:number;y:number;tx:number;ty:number;t:number;mode:string;phase:number;speed:number}
interface CoinDrop{x:number;y:number;val:number;life:number}
interface Particle{x:number;y:number;vy:number;life:number;txt:string;size:number}
const STARS=Array.from({length:90},(_,i)=>({x:(i*137.5)%1280,y:(i*89.3)%190,r:(i%3)*.6+.7}));
const variantColor=(o:OwnedRec,baseHue:number):string=>{
 if(o.variant==='Albino')return '#fff7ec'; if(o.variant==='Golden')return '#ffd24d'; if(o.variant==='Pastel')return `hsl(${baseHue} 85% 82%)`;
 if(o.variant==='Rainbow')return `hsl(${(Date.now()/40+baseHue)%360} 85% 72%)`;
 return `hsl(${baseHue} 62% 62%)`;
};
function roundRectPath(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}

type PackKey='meadow'|'blossom'|'nightfall'|'crystal'|'royal'|'critter'|'accessory'|'sticker';
const PACKS:{key:PackKey;name:string;emoji:string;cost:number;cur:'coins'|'honey'|'jelly';desc:string;pool:string}[]=[
 {key:'meadow',name:'Meadow Bee Pack',emoji:'🐝',cost:100,cur:'coins',desc:'Classic meadow bees',pool:'Common–Uncommon favourites'},
 {key:'blossom',name:'Blossom Bee Pack',emoji:'🌸',cost:60,cur:'honey',desc:'Flower-loving bees',pool:'Blossom pool'},
 {key:'nightfall',name:'Nightfall Pack',emoji:'🌙',cost:250,cur:'coins',desc:'Twilight & rare bees',pool:'Nightfall + Rare+'},
 {key:'crystal',name:'Crystal Pack',emoji:'💎',cost:12,cur:'jelly',desc:'Glistening crystal bees',pool:'Crystal + Epic chances'},
 {key:'royal',name:'Royal Pack',emoji:'👑',cost:800,cur:'honey',desc:'Queens & legends',pool:'Rare+ & Queen Bees'},
 {key:'critter',name:'Critter Crate',emoji:'🥚',cost:250,cur:'coins',desc:'Pasture babies!',pool:'80+ critters'},
 {key:'accessory',name:'Accessory Pack',emoji:'🎩',cost:40,cur:'honey',desc:'Hats, held items & scarves',pool:'132 accessories'},
 {key:'sticker',name:'Sticker & Decor Pack',emoji:'🌈',cost:60,cur:'honey',desc:'Glossy & holographic stickers',pool:'108 stickers'},
];
interface PackResult{label:string;emoji:string;detail:string;isNew:boolean;kind:string}

export default function App(){
 const initRef=useRef<{save:Save;report:any}|null>(null);
 if(!initRef.current) initRef.current=loadInitial();
 const [S,setS]=useState<Save>(initRef.current.save);
 const [report,setReport]=useState<any>(initRef.current.report);
 const [tab,setTab]=useState<string>('packs');
 const [drawer,setDrawer]=useState(true);
 const [toast,setToast]=useState('');
 const [packResults,setPackResults]=useState<PackResult[]|null>(null);
 const [packTitle,setPackTitle]=useState('');
 const [selectedUid,setSelectedUid]=useState<string>('');
 const [breedA,setBreedA]=useState(''); const [breedB,setBreedB]=useState('');
 const [search,setSearch]=useState(''); const [filterKind,setFilterKind]=useState('all'); const [filterVar,setFilterVar]=useState('all');
 const [dexTab,setDexTab]=useState<'bees'|'critters'|'acc'|'stickers'|'flowers'|'decor'>('bees'); const [dexQ,setDexQ]=useState('');
 const [treatMode,setTreatMode]=useState(false);
 const [selectedHive,setSelectedHive]=useState('h1');
 const [stickerPick,setStickerPick]=useState('s0'); const [stX,setStX]=useState(.5); const [stY,setStY]=useState(.45); const [stRot,setStRot]=useState(0); const [stScale,setStScale]=useState(1);
 const [importStr,setImportStr]=useState(''); const [showImport,setShowImport]=useState(false);
 const [confirmPrestige,setConfirmPrestige]=useState(false);
 const [audio,setAudio]=useState({on:false,rain:0,buzz:0,chime:true,music:0});
 const [pomo,setPomo]=useState({mode:'focus' as 'focus'|'break',left:25*60,running:false});
 const SRef=useRef(S); SRef.current=S;
 const pomoRef=useRef(pomo); pomoRef.current=pomo;
 const canvasRef=useRef<HTMLCanvasElement|null>(null);
 const agentsRef=useRef<Map<string,Agent>>(new Map());
 const particlesRef=useRef<Particle[]>([]);
 const coinsRef=useRef<CoinDrop[]>([]);
 const audioRef=useRef<{ctx:AudioContext;rainGain?:GainNode;buzzGain?:GainNode;buzzOsc?:OscillatorNode}|null>(null);
 const frenzyRef=useRef<{x:number;until:number}|null>(null);

 const rates=useMemo(()=>computeRates(S),[S]);
 const selected=S.owned.find(o=>o.uid===selectedUid)||S.owned[0];
 const hearts=(o:OwnedRec)=>1+Math.min(9,Math.floor(o.bond/5));
 const tell=(msg:string)=>{setToast(msg); window.setTimeout(()=>setToast(t=>t===msg?'':t),2800);};
 const playTone=(f=880,d=.12)=>{ try{ if(!audioRef.current) return; const ctx=audioRef.current.ctx; if(ctx.state==='suspended')ctx.resume(); const o=ctx.createOscillator(),g=ctx.createGain(); o.frequency.value=f; o.type='sine'; g.gain.setValueAtTime(.1,ctx.currentTime); g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+d); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime+d);}catch{} };

 useEffect(()=>{ const id=window.setInterval(()=>setS(prev=>tickSave(prev)),1000); return ()=>clearInterval(id); },[]);
 useEffect(()=>{ const id=window.setInterval(()=>{ try{ localStorage.setItem(LS,JSON.stringify({...SRef.current,lastTick:Date.now()})); }catch{} },20000); return ()=>clearInterval(id); },[]);
 useEffect(()=>{ const saveNow=()=>{try{localStorage.setItem(LS,JSON.stringify({...SRef.current,lastTick:Date.now()}))}catch{}}; window.addEventListener('beforeunload',saveNow); return ()=>window.removeEventListener('beforeunload',saveNow); },[]);
 useEffect(()=>{ if(!pomo.running)return; const id=window.setInterval(()=>{ const p=pomoRef.current; if(p.left<=1){ if(p.mode==='focus'){ setS(prev=>{ const pick=ACCESSORIES[Math.floor(Math.random()*ACCESSORIES.length)]; const isNew=!prev.accOwned.includes(pick.id); return {...prev, accOwned:isNew?[...prev.accOwned,pick.id]:prev.accOwned, stardust:prev.stardust+(isNew?0:3)};}); tell('🍅 Focus complete! Bonus Accessory Pack earned — see Sanctuary!'); } setPomo({mode:p.mode==='focus'?'break':'focus', left:p.mode==='focus'?5*60:25*60, running:p.mode==='focus'}); } else setPomo({...p,left:p.left-1}); },1000); return ()=>clearInterval(id); },[pomo.running]); // eslint-disable-line
 useEffect(()=>{ if(!audio.on){ try{audioRef.current?.ctx.close()}catch{} audioRef.current=null; return; }
   try{ const ctx=new (window.AudioContext||(window as any).webkitAudioContext)(); const a:any={ctx};
     const buf=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate); const d=buf.getChannelData(0); for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
     const src=ctx.createBufferSource(); src.buffer=buf; src.loop=true; const f=ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=900; const g=ctx.createGain(); g.gain.value=audio.rain*0.15; src.connect(f).connect(g).connect(ctx.destination); src.start(); a.rainGain=g;
     const osc=ctx.createOscillator(); osc.type='sawtooth'; osc.frequency.value=165; const og=ctx.createGain(); og.gain.value=audio.buzz*0.015; const of=ctx.createBiquadFilter(); of.type='lowpass'; of.frequency.value=500; osc.connect(of).connect(og).connect(ctx.destination); osc.start(); a.buzzGain=og; a.buzzOsc=osc;
     audioRef.current=a;
   }catch{}
 },[audio.on]); // eslint-disable-line
 useEffect(()=>{ if(audioRef.current){ if(audioRef.current.rainGain)audioRef.current.rainGain.gain.value=audio.rain*0.15; if(audioRef.current.buzzGain)audioRef.current.buzzGain.gain.value=audio.buzz*0.015; } },[audio.rain,audio.buzz]);
 useEffect(()=>{ if(audio.music>0&&audio.on){ const notes=[523,587,659,784,880]; let i=0; const id=window.setInterval(()=>{playTone(notes[i++%notes.length]*audio.music,.4);},620); return ()=>clearInterval(id);} },[audio.music,audio.on]); // eslint-disable-line

 useEffect(()=>{
  let raf=0; let last=0;
  const loop=(tms:number)=>{ raf=requestAnimationFrame(loop); const s=SRef.current; const fps=s.fps||30; if(tms-last<1000/fps)return; const dt=Math.min(.05,(tms-last)/1000||.016); last=tms;
   const cv=canvasRef.current; if(!cv)return; const ctx=cv.getContext('2d'); if(!ctx)return;
   const rect=cv.getBoundingClientRect(); const dpr=Math.min(2,window.devicePixelRatio||1);
   const W=1280,H=330; if(cv.width!==Math.round(rect.width*dpr)||cv.height!==Math.round(rect.height*dpr)){cv.width=Math.max(300,Math.round(rect.width*dpr)); cv.height=Math.max(200,Math.round(rect.height*dpr));}
   ctx.setTransform(cv.width/W,0,0,cv.height/H,0,0); ctx.clearRect(0,0,W,H);
   const now=tms; const hour=new Date().getHours();
   let phase='day'; if(s.timeLock!=='auto')phase=s.timeLock; else if(hour>=5&&hour<8)phase='dawn'; else if(hour>=8&&hour<17)phase='day'; else if(hour>=17&&hour<20)phase='golden'; else phase='night';
   const zone=ZONES[s.activeZone]||ZONES[0];
   const skyC:Record<string,[string,string]>={dawn:['#ffd9e8','#fff1c9'],day:[zone.sky[0],zone.sky[1]],golden:['#ffc98a','#ffe9b8'],night:['#23235c','#4a3f8f']};
   const sc=skyC[phase]||skyC.day; const grad=ctx.createLinearGradient(0,0,0,H); grad.addColorStop(0,sc[0]); grad.addColorStop(1,sc[1]); ctx.fillStyle=grad; ctx.fillRect(0,0,W,H);
   if(phase==='night'){ ctx.fillStyle='#fff'; for(const st of STARS){ctx.globalAlpha=.5+.5*Math.sin(now/700+st.x); ctx.beginPath();ctx.arc(st.x,st.y,st.r,0,7);ctx.fill();} ctx.globalAlpha=1; }
   const sunX=150+((phase==='dawn'?0.15:phase==='golden'?0.85:phase==='night'?0.8:0.5)*(W-300));
   ctx.font='34px serif'; ctx.textAlign='center'; ctx.fillText(phase==='night'?'🌙':'☀️',sunX,phase==='night'?72:92);
   ctx.fillStyle=phase==='night'?'#2e4a3a':'#a8dba8'; ctx.beginPath(); ctx.ellipse(280,235,420,55,0,Math.PI,0); ctx.ellipse(950,240,480,62,0,Math.PI,0); ctx.fill();
   const grassTop=232;
   ctx.fillStyle=zone.grass; ctx.fillRect(0,grassTop,W,H-grassTop);
   ctx.fillStyle='rgba(255,255,255,.08)'; for(let i=0;i<40;i++){const gx=(i*97)%W; ctx.fillRect(gx,grassTop+((i*53)%85),26,3);}
   if(s.weather==='Sunshower'){ctx.strokeStyle='rgba(120,180,255,.55)';ctx.lineWidth=2;for(let i=0;i<36;i++){const x=(i*173+now/3)%W; const y=(i*67+now/2)%grassTop; ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-4,y+14);ctx.stroke();}}
   if(s.weather==='Blossom Breeze'){ctx.font='15px serif';for(let i=0;i<22;i++){const x=(i*211+now/8)%W; const y=20+((i*97+now/18)%200); ctx.fillText('🌸',x,y+Math.sin(now/400+i)*8);}}
   if(s.weather==='Firefly Evening'||phase==='night'){for(let i=0;i<26;i++){const x=40+(i*173)%1200+Math.sin(now/900+i)*22; const y=120+(i*71)%120+Math.cos(now/700+i)*14; ctx.fillStyle=`rgba(255,240,150,${.35+.6*Math.abs(Math.sin(now/500+i))})`; ctx.beginPath();ctx.arc(x,y,2.6,0,7);ctx.fill();}}

   const visibleCrit=s.owned.filter(o=>o.kind==='critter'&&(o.zone===s.activeZone||o.fav)).slice(0,34);
   const visibleBee=s.owned.filter(o=>o.kind==='bee'&&(o.zone===s.activeZone||o.fav)).slice(0,22);
   const seen=new Set<string>(); const ensure=(rec:OwnedRec,isBee:boolean):Agent=>{ seen.add(rec.uid); let a=agentsRef.current.get(rec.uid); if(!a){a={x:120+Math.random()*(W-240),y:isBee?70+Math.random()*110:grassTop+42+Math.random()*42,tx:0,ty:0,t:Math.random()*3,mode:'scamper',phase:Math.random()*7,speed:isBee?70+Math.random()*50:26+Math.random()*30}; a.tx=a.x;a.ty=a.y; agentsRef.current.set(rec.uid,a);} return a; };
   const step=(a:Agent,dt:number)=>{ a.t-=dt; const fr=frenzyRef.current; const frenzy=!!(fr&&fr.until>now); const tx=frenzy&&fr?fr.x:a.tx, ty=frenzy?grassTop+58:a.ty; const dx=tx-a.x,dy=ty-a.y; const d=Math.hypot(dx,dy); if(d>6){const sp=a.speed*(frenzy?3.2:1); a.x+=dx/d*sp*dt; a.y+=dy/d*sp*dt;} };
   const pickTarget=(a:Agent,isBee:boolean)=>{ if(isBee){ const p=s.patches[Math.floor(Math.random()*s.patches.length)]; if(p){a.tx=p.x*W+Math.sin(now/300)*26; a.ty=grassTop-26+Math.cos(now/260)*10;} else {a.tx=100+Math.random()*(W-200);a.ty=60+Math.random()*120;} a.mode='pollinate'; }
     else { const r=Math.random(); if(r<.18){a.mode='snooze';a.t=4;} else if(r<.33){a.mode='sniff'; const p=s.patches[Math.floor(Math.random()*s.patches.length)]; a.tx=p?p.x*W:100+Math.random()*(W-200); a.ty=grassTop+50;} else if(r<.45){a.mode='play';a.t=2;} else {a.mode='scamper'; a.tx=60+Math.random()*(W-120); a.ty=grassTop+38+Math.random()*48;} }
     if(a.mode!=='snooze')a.t=2.5+Math.random()*3; };

   ctx.textAlign='center'; for(const d of s.decorPlaced){const def=DECOR.find(x=>x.id===d.decor); if(!def)continue; ctx.font='32px serif'; ctx.fillText(def.emoji,d.x*W,grassTop+72);}
   for(const p of s.patches){const f=FLOWERS[p.flower]; if(!f)continue; const x=p.x*W; const fy=grassTop+18+((p.id.charCodeAt(1)||0)%44); ctx.strokeStyle='#3e8e3a';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,fy+26);ctx.lineTo(x,fy);ctx.stroke();
     ctx.fillStyle=f.color; for(let k=0;k<5;k++){const ang=k/5*Math.PI*2+now/900; ctx.beginPath();ctx.arc(x+Math.cos(ang)*12,fy-6+Math.sin(ang)*9,9,0,7);ctx.fill();}
     ctx.font='21px serif';ctx.fillText(f.emoji,x,fy+3);
     ctx.fillStyle='rgba(0,0,0,.18)';ctx.fillRect(x-16,fy+30,32,4); ctx.fillStyle='#ffb340';ctx.fillRect(x-16,fy+30,32*p.progress/100,4); }

   const hivesHere=s.hives.filter(h=>h.zone===s.activeZone);
   hivesHere.forEach((h,idx)=>{ const hx=105+idx*178; const hy=grassTop-8; const sel=selectedHiveRef.current===h.id;
     ctx.save(); ctx.translate(hx,hy);
     if(sel){ctx.strokeStyle='#ff8fab';ctx.lineWidth=4;ctx.strokeRect(-52,-118,104,122);}
     ctx.fillStyle='#8a5a33';ctx.fillRect(-34,-14,68,8);
     const bodyCols=[h.color,'#f7c873',h.color]; for(let lvl=0;lvl<3;lvl++){ctx.fillStyle=bodyCols[lvl]; const wdt=88-lvl*10; roundRectPath(ctx,-wdt/2,-28-lvl*26-24,wdt,27,9); ctx.fill(); ctx.strokeStyle='rgba(120,70,10,.35)';ctx.lineWidth=2;ctx.stroke();}
     if(h.theme==='Mushroom Hive'){ctx.fillStyle='#e05252';ctx.beginPath();ctx.ellipse(0,-86,58,24,0,Math.PI,0);ctx.fill();ctx.fillStyle='#fff';for(let i=0;i<4;i++){ctx.beginPath();ctx.arc(-34+i*22,-94,5,0,7);ctx.fill();}}
     else if(h.theme==='Glass Terrarium'){ctx.fillStyle='rgba(170,225,255,.55)';roundRectPath(ctx,-46,-118,92,36,10);ctx.fill();ctx.font='18px serif';ctx.fillText('🌸',-12,-92);ctx.fillText('🍀',16,-94);}
     else if(h.theme==='Cottage Hive'){ctx.fillStyle='#b5533c';ctx.beginPath();ctx.moveTo(-56,-84);ctx.lineTo(0,-122);ctx.lineTo(56,-84);ctx.closePath();ctx.fill();ctx.fillStyle='#ddd';ctx.fillRect(28,-112,14,22);}
     else if(h.theme==='Honey Pot'){ctx.fillStyle='#e08a2e';ctx.beginPath();ctx.ellipse(0,-88,42,22,0,0,7);ctx.fill();ctx.font='16px serif';ctx.fillText('🍯',0,-80);}
     else if(h.theme==='Star Lantern'){ctx.fillStyle='#5a4a8a';ctx.beginPath();ctx.moveTo(-52,-84);ctx.lineTo(0,-118);ctx.lineTo(52,-84);ctx.closePath();ctx.fill();ctx.font='15px serif';ctx.fillText('⭐',0,-88);}
     else {ctx.fillStyle='#c97b3d';ctx.beginPath();ctx.moveTo(-54,-84);ctx.lineTo(0,-116);ctx.lineTo(54,-84);ctx.closePath();ctx.fill();}
     ctx.fillStyle='#5a3a12';ctx.beginPath();ctx.ellipse(0,-34,11,7,0,0,7);ctx.fill();
     for(const st of h.stickers){const def=STICKERS.find(x=>x.id===st.sid); if(!def)continue; ctx.save(); ctx.translate((st.x-.5)*76,-58+(st.y-.5)*66); ctx.rotate(st.rot); ctx.scale(st.scale,st.scale); ctx.font='19px serif'; ctx.fillText(def.emoji,0,6); if(def.finish==='Holographic'){ctx.font='10px serif';ctx.fillText('✨',10,-6);} ctx.restore();}
     ctx.restore();
     ctx.font='700 11px system-ui';ctx.shadowColor='rgba(0,0,0,.7)';ctx.shadowBlur=4;ctx.fillStyle='#ffe9a8';ctx.fillText(h.name,hx,hy-124);ctx.shadowBlur=0;
   });

   for(const e of s.eggs){const x=640+(s.eggs.indexOf(e)*70); const y=grassTop+78; ctx.font='26px serif'; ctx.fillText(e.hatchSec<=0?'🐣':'🥚',x,y); ctx.font='700 10px system-ui';ctx.fillStyle='#5a3a12';ctx.fillText(e.hatchSec<=0?'ready!':`${Math.ceil(e.hatchSec)}s`,x,y+16);}

   for(const o of visibleCrit){ const a=ensure(o,false); if(a.t<=0)pickTarget(a,false); step(a,dt);
     const def=CRITTERS[o.species]; const stg=stageOf(o); const sc2=stg==='Baby'?.58:stg==='Juvenile'?.78:stg==='Adult'?1:1.14;
     const hopping=a.mode==='play'?Math.abs(Math.sin(now/130+a.phase))*-14:Math.sin(now/160+a.phase)*2;
     const baseHue=(o.species*47)%360; const col=variantColor(o,baseHue);
     ctx.save(); ctx.translate(a.x,a.y+hopping); ctx.scale(sc2,sc2);
     ctx.fillStyle='rgba(0,0,0,.18)';ctx.beginPath();ctx.ellipse(0,20,26,7,0,0,7);ctx.fill();
     ctx.fillStyle=col;
     const plan=def?.plan||'rabbit';
     ctx.beginPath();ctx.ellipse(0,2,27,20,0,0,7);ctx.fill();
     if(plan==='rabbit'){ctx.beginPath();ctx.ellipse(-9,-26,6,16,-.2,0,7);ctx.ellipse(9,-26,6,16,.2,0,7);ctx.fill();}
     if(plan==='sheep'||plan==='alpaca'){for(let i=0;i<6;i++){ctx.beginPath();ctx.arc(-20+i*8,-12+((i%2)*6),10,0,7);ctx.fill();} if(plan==='alpaca'){roundRectPath(ctx,14,-28,13,28,6);ctx.fill();}}
     if(plan==='deer'||plan==='goat'){ctx.strokeStyle='#8a6a42';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-8,-20);ctx.lineTo(-16,-34);ctx.moveTo(8,-20);ctx.lineTo(16,-34);ctx.stroke();}
     if(plan==='dragon'){ctx.fillStyle='#ff9db1';ctx.beginPath();ctx.moveTo(-20,-6);ctx.lineTo(-38,-20);ctx.lineTo(-18,6);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(20,-6);ctx.lineTo(38,-20);ctx.lineTo(18,6);ctx.closePath();ctx.fill();ctx.fillStyle=col;}
     if(plan==='duck'||plan==='chick'||plan==='penguin'){ctx.fillStyle='#ffb340';ctx.beginPath();ctx.ellipse(14,-6,8,5,0,0,7);ctx.fill();ctx.fillStyle=col;}
     if(plan==='frog'||plan==='axo'){ctx.beginPath();ctx.arc(-10,-18,7,0,7);ctx.arc(10,-18,7,0,7);ctx.fill();}
     if(plan==='hedge'){ctx.fillStyle='#8a6a4a';for(let i=0;i<7;i++){ctx.beginPath();ctx.ellipse(-22+i*7,-12,5,11,(i-3)*.35,0,7);ctx.fill();}ctx.fillStyle=col;}
     if(plan==='fox'||plan==='cat'||plan==='dog'){ctx.beginPath();ctx.moveTo(-16,-16);ctx.lineTo(-12,-28);ctx.lineTo(-3,-17);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(16,-16);ctx.lineTo(12,-28);ctx.lineTo(3,-17);ctx.closePath();ctx.fill();
       ctx.strokeStyle=col;ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(-26,4);ctx.quadraticCurveTo(-38,10,-34,20);ctx.stroke();}
     if(plan==='bear'||plan==='panda'||plan==='koala'){ctx.beginPath();ctx.arc(-14,-18,8,0,7);ctx.arc(14,-18,8,0,7);ctx.fill();}
     if(plan==='pig'||plan==='calf'){ctx.fillStyle='#ffb1cd';ctx.beginPath();ctx.ellipse(20,-4,8,6,0,0,7);ctx.fill();ctx.fillStyle=col;}
     if(plan==='mush'){ctx.fillStyle='#e05252';ctx.beginPath();ctx.ellipse(0,-20,20,12,0,Math.PI,0);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-8,-24,3,0,7);ctx.arc(7,-27,2.5,0,7);ctx.fill();}
     if(plan==='slime'){ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,0,26,22,0,Math.PI,0);ctx.fill();}
     ctx.fillStyle='#332211'; if(a.mode==='snooze'){ctx.font='9px serif';ctx.fillText('–',-7,-6);ctx.fillText('–',8,-6);} else {ctx.beginPath();ctx.arc(-8,-6,2.4,0,7);ctx.arc(9,-6,2.4,0,7);ctx.fill(); ctx.strokeStyle='#332211';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(0,-2,6,.15*Math.PI,.85*Math.PI);ctx.stroke();}
     ctx.fillStyle='rgba(255,140,170,.55)';ctx.beginPath();ctx.ellipse(-16,0,5,3,0,0,7);ctx.ellipse(17,0,5,3,0,0,7);ctx.fill();
     const accH=o.head?ACCESSORIES.find(x=>x.id===o.head):null; const accHeld=o.held?ACCESSORIES.find(x=>x.id===o.held):null; const accN=o.neck?ACCESSORIES.find(x=>x.id===o.neck):null;
     ctx.font='19px serif'; if(accH)ctx.fillText(accH.emoji,0,-30); if(accHeld)ctx.fillText(accHeld.emoji,30,8); if(accN)ctx.fillText(accN.emoji,0,14);
     if(o.variant==='Golden'){ctx.font='12px serif';ctx.fillText('✨',-18,-22);}
     if(o.variant==='Rainbow'){ctx.font='11px serif';for(let i=0;i<3;i++)ctx.fillText('✨',-16+i*14,-24+Math.sin(now/300+i)*4);}
     ctx.restore();
     ctx.font='15px serif'; ctx.fillText(def?.emoji||'🐾',a.x,a.y-26*sc2+hopping);
     if(a.mode==='snooze'){ctx.font='700 13px serif';ctx.fillStyle='#7aa7ff';ctx.fillText('Z z',a.x+20,a.y-28+hopping);}
     if(o.fav||selectedUidRef.current===o.uid){ctx.font='700 10px system-ui';ctx.fillStyle='rgba(60,40,10,.9)';ctx.fillText(`${o.fav?'⭐ ':''}${o.name} ${'♥'.repeat(Math.min(5,hearts(o)))}`,a.x,a.y+34);}
   }
   for(const o of visibleBee){ const a=ensure(o,true); if(a.t<=0)pickTarget(a,true);
     const wag=Math.sin(now/350+a.phase);
     step(a,dt); a.x+=wag*dt*22; a.y+=Math.cos(now/280+a.phase)*dt*14;
     const def=BEES[o.species]; const hue=def?.hue||45;
     ctx.save();ctx.translate(a.x,a.y); const flap=Math.sin(now/40+a.phase)*4;
     ctx.fillStyle='rgba(255,255,255,.75)';ctx.beginPath();ctx.ellipse(-4,-10-flap*.4,11,6,-.6,0,7);ctx.fill();ctx.beginPath();ctx.ellipse(7,-11+flap*.4,10,5,.6,0,7);ctx.fill();
     ctx.fillStyle=variantColor(o,o.variant==='Standard'?48:hue); ctx.beginPath();ctx.ellipse(0,0,15,11,0,0,7);ctx.fill();
     ctx.strokeStyle='#4a3410';ctx.lineWidth=3;for(const sx of [-6,1,8]){ctx.beginPath();ctx.moveTo(sx,-9);ctx.lineTo(sx,9);ctx.stroke();}
     ctx.fillStyle='#332211';ctx.beginPath();ctx.arc(9,-2,2.2,0,7);ctx.fill();
     const accH=o.head?ACCESSORIES.find(x=>x.id===o.head):null; const accHeld=o.held?ACCESSORIES.find(x=>x.id===o.held):null;
     ctx.font='13px serif'; if(accH)ctx.fillText(accH.emoji,0,-13); if(accHeld)ctx.fillText(accHeld.emoji,17,7);
     if(o.variant==='Rainbow'){ctx.font='10px serif';ctx.fillText('🌈',-14,10);}
     ctx.restore();
   }
   for(const k of Array.from(agentsRef.current.keys())) if(!seen.has(k)) agentsRef.current.delete(k);
   if(Math.random()<dt*0.5) coinsRef.current.push({x:80+Math.random()*(W-160),y:grassTop+50+Math.random()*36,val:Math.max(1,Math.round(ratesRef.current.coins*0.6+2)),life:9});
   coinsRef.current=coinsRef.current.filter(c=>{c.life-=dt; if(c.life<=0)return false; ctx.font='17px serif'; const bob=Math.sin(now/300+c.x)*3; ctx.fillText('🪙',c.x,c.y+bob); ctx.font='700 9px system-ui';ctx.fillStyle='#7a4a12';ctx.fillText(fmt(c.val),c.x,c.y+14+bob); return true;});
   particlesRef.current=particlesRef.current.filter(p=>{p.life-=dt;p.y+=p.vy*dt; if(p.life<=0)return false; ctx.globalAlpha=Math.min(1,p.life); ctx.font=`${p.size}px serif`; ctx.fillText(p.txt,p.x,p.y); ctx.globalAlpha=1; return true;});
   if(frenzyRef.current&&frenzyRef.current.until>now){ctx.font='16px serif';for(let i=0;i<5;i++)ctx.fillText('🍓',frenzyRef.current.x-30+i*16,grassTop+72+((i*13)%10));}
   ctx.textAlign='left';
  };
  raf=requestAnimationFrame(loop); return ()=>cancelAnimationFrame(raf);
 },[]); // eslint-disable-line
 const selectedUidRef=useRef(''); selectedUidRef.current=selectedUid;
 const selectedHiveRef=useRef('h1'); selectedHiveRef.current=selectedHive;
 const ratesRef=useRef(rates); ratesRef.current=rates;

 function openPack(pack:PackKey,count:number){
  const def=PACKS.find(p=>p.key===pack)!; const total=def.cost*count;
  if((S as any)[def.cur]<total){tell(`Not enough ${def.cur} — need ${fmt(total)} ${def.cur}.`);return;}
  const luck=(S.luckUntil>Date.now()?2:1), rBoost=(S.prestige['rainbow']||0)*0.12 + (flowerBonus(S).moonbell?0.25:0);
  const pityThreshold=Math.max(18,Math.round(34*(1-(S.prestige['pity']||0)*0.12)));
  let pity=S.pity[pack]||0;
  const agg=new Map<string,PackResult & {n:number}>();
  let newOwned:OwnedRec[]=[]; let newAcc:string[]=[]; let newStk:string[]=[]; let newDexB:number[]=[]; let newDexC:number[]=[];
  let bonus={jelly:0,stardust:0,coins:0,honey:0,fluff:0};
  const ownedSpecies=new Set(S.owned.map(o=>o.kind+':'+o.species)); const dexB=new Set(S.dexBees), dexC=new Set(S.dexCritters);
  const accSet=new Set(S.accOwned), stkSet=new Set(S.stickerOwned);
  const addAgg=(key:string,r:PackResult)=>{ const e=agg.get(key); if(e)e.n++; else agg.set(key,{...r,n:1}); };
  for(let i=0;i<count;i++){
    pity++;
    const forceRare=pity>=pityThreshold;
    if(pack==='accessory'){
      const pool=forceRare?ACCESSORIES.filter(a=>a.rarity==='Rare'||a.rarity==='Epic'):ACCESSORIES;
      const item=pool[Math.floor(Math.random()*pool.length)]; const isNew=!accSet.has(item.id);
      if(isNew){accSet.add(item.id); newAcc.push(item.id);} else {bonus.stardust+=item.rarity==='Epic'?3:1; bonus.fluff+=1;}
      if(item.rarity==='Epic'||item.rarity==='Rare')pity=0;
      addAgg('acc'+item.id,{label:item.name,emoji:item.emoji,detail:`${item.cat} · ${item.rarity}`,isNew,kind:'acc'});
    } else if(pack==='sticker'){
      const item=STICKERS[Math.floor(Math.random()*STICKERS.length)]; const isNew=!stkSet.has(item.id);
      if(isNew){stkSet.add(item.id); newStk.push(item.id);} else bonus.stardust+=1;
      addAgg('stk'+item.id,{label:item.name,emoji:item.emoji,detail:`${item.finish} · ${item.rarity}`,isNew,kind:'stk'});
    } else if(pack==='critter'){
      const forced=forceRare?CRITTERS.filter(c=>['Rare','Epic','Legendary'].includes(c.rarity)):CRITTERS;
      const sp=forced[Math.floor(Math.random()*forced.length)]; const variant=rollVariant(luck,rBoost); const key='critter:'+sp.id+':'+variant;
      const isNewSpecies=!dexC.has(sp.id); if(isNewSpecies){dexC.add(sp.id); newDexC.push(sp.id);}
      const isDup=ownedSpecies.has('critter:'+sp.id);
      if(isDup&&!isNewSpecies){ bonus.coins+=Math.round(sp.base*20); bonus.fluff+=3; if(Math.random()<.2)bonus.jelly+=1; }
      else { const rec=makeOwned('critter',sp.id,variant,luck,rBoost); newOwned.push(rec); ownedSpecies.add('critter:'+sp.id); }
      if(['Rare','Epic','Legendary'].includes(sp.rarity))pity=0;
      addAgg(key,{label:sp.name,emoji:sp.emoji,detail:`${sp.rarity} · ${variant} ${VARIANT_EMOJI[variant]} · ${sp.trait}`,isNew:isNewSpecies,kind:'critter'});
    } else {
      let pool:typeof BEES;
      if(pack==='meadow')pool=BEES.filter(b=>b.id<90);
      else if(pack==='blossom')pool=BEES.filter(b=>b.pack==='Blossom Pack'||b.id%4===3);
      else if(pack==='nightfall')pool=BEES.filter(b=>b.pack==='Nightfall Pack'||['Rare','Epic','Legendary','Mythic'].includes(b.rarity));
      else if(pack==='crystal')pool=BEES.filter(b=>b.pack==='Crystal Pack'||['Epic','Legendary','Mythic'].includes(b.rarity)||b.id%7===0);
      else pool=BEES.filter(b=>['Rare','Epic','Legendary','Mythic'].includes(b.rarity));
      if(forceRare)pool=pool.filter(b=>['Rare','Epic','Legendary','Mythic'].includes(b.rarity));
      const w=(b:any)=>({Common:100,Uncommon:45,Rare:18,Epic:7,Legendary:2.5,Mythic:0.8} as Record<string,number>)[b.rarity]||1;
      let tot=pool.reduce((acc,b)=>acc+w(b),0), rr=Math.random()*tot, sp=pool[pool.length-1]; for(const b of pool){rr-=w(b); if(rr<=0){sp=b;break;}}
      const variant=rollVariant(luck,rBoost); const isNewSpecies=!dexB.has(sp.id); if(isNewSpecies){dexB.add(sp.id); newDexB.push(sp.id);}
      const isDup=ownedSpecies.has('bee:'+sp.id);
      if(isDup&&!isNewSpecies){ bonus.jelly+=sp.rarity==='Common'?1:2; bonus.honey+=10; if(sp.rarity==='Mythic'||sp.rarity==='Legendary')bonus.stardust+=5; }
      else { const rec=makeOwned('bee',sp.id,variant,luck,rBoost); newOwned.push(rec); ownedSpecies.add('bee:'+sp.id); }
      if(['Epic','Legendary','Mythic'].includes(sp.rarity))pity=0;
      addAgg('bee'+sp.id+variant,{label:sp.name,emoji:sp.emoji,detail:`${sp.rarity} · ${variant} · ${sp.trait}`,isNew:isNewSpecies,kind:'bee'});
    }
  }
  const aggregated=Array.from(agg.values()).map(e=>({...e,label:e.n>1?`${e.label} ×${e.n}`:e.label}));
  setS(prev=>{ const base={...prev}; (base as any)[def.cur]=Math.max(0,(prev as any)[def.cur]-total);
    return {...base, owned:[...prev.owned,...newOwned], dexBees:[...prev.dexBees,...newDexB], dexCritters:[...prev.dexCritters,...newDexC],
      accOwned:[...prev.accOwned,...newAcc], stickerOwned:[...prev.stickerOwned,...newStk],
      pity:{...prev.pity,[pack]:pity}, jelly:prev.jelly+bonus.jelly, stardust:prev.stardust+bonus.stardust, coins:base.coins+bonus.coins, honey:base.honey+bonus.honey, fluff:prev.fluff+bonus.fluff,
      stats:{...prev.stats,packs:prev.stats.packs+count}}; });
  setPackTitle(`${def.emoji} ${def.name} ×${count} ${count>=10?'— Fast Rip! ⚡':''}`);
  setPackResults(aggregated); playTone(990,.2); window.setTimeout(()=>playTone(1320,.25),120);
  if(bonus.jelly||bonus.stardust) tell(`Duplicates sparkled into +${bonus.jelly} Royal Jelly, +${bonus.stardust} Stardust ✨`);
 }
 function patchOwned(uid:string,fn:(o:OwnedRec)=>OwnedRec){ setS(prev=>({...prev,owned:prev.owned.map(o=>o.uid===uid?fn({...o}):o)})); }
 function petCreature(o:OwnedRec,atX:number,atY:number){
   const traitBoost=o.trait==='Cuddle Magnet'?2:1;
   patchOwned(o.uid,x=>({...x,bond:x.bond+1*traitBoost,joyUntil:Date.now()+30000}));
   setS(prev=>({...prev,stats:{...prev.stats,pets:prev.stats.pets+1}}));
   for(let i=0;i<6;i++)particlesRef.current.push({x:atX+(Math.random()-.5)*36,y:atY-14,vy:-26-Math.random()*20,life:1.1,txt:i%2?'💗':'✨',size:14+Math.random()*8});
   playTone(o.kind==='bee'?620:520,.12); if(audio.chime)window.setTimeout(()=>playTone(880,.15),70);
   tell(`${o.name} feels loved! Bond +${traitBoost} · 2× joy for 30s 💛`);
 }
 function scatterTreats(x:number){
   frenzyRef.current={x,until:Date.now()+60000};
   for(let i=0;i<8;i++)particlesRef.current.push({x:x+(Math.random()-.5)*70,y:250+Math.random()*30,vy:-8,life:1.4,txt:i%3?'🍓':'🍯',size:15});
   setS(prev=>({...prev,owned:prev.owned.map(o=>{ if(o.kind==='critter'&&Math.random()<.7)return {...o,bond:o.bond+1,joyUntil:Date.now()+60000}; return o;})}));
   tell('Happy Frenzy! 🍓 Treats scattered — critters scamper over!');
 }
 function onCanvasClick(e:React.MouseEvent<HTMLCanvasElement>){
   const cv=canvasRef.current; if(!cv)return; const rect=cv.getBoundingClientRect();
   const x=(e.clientX-rect.left)/rect.width*1280, y=(e.clientY-rect.top)/rect.height*330;
   const ci=coinsRef.current.findIndex(c=>Math.hypot(c.x-x,c.y-y)<26);
   if(ci>=0){ const c=coinsRef.current[ci]; coinsRef.current.splice(ci,1); setS(prev=>({...prev,coins:prev.coins+c.val,stats:{...prev.stats,totalCoins:prev.stats.totalCoins+c.val}})); particlesRef.current.push({x:c.x,y:c.y-8,vy:-30,life:.8,txt:'+'+fmt(c.val)+' 🪙',size:14}); playTone(1150,.1); return; }
   const grassTop=232; const hivesHere=S.hives.filter(h=>h.zone===S.activeZone);
   for(let i=0;i<hivesHere.length;i++){ const hx=105+i*178, hy=grassTop-8; if(Math.abs(x-hx)<56&&y>hy-130&&y<hy+8){ const h=hivesHere[i]; setSelectedHive(h.id);
     if(tab==='hives'&&drawer){ setS(prev=>({...prev,hives:prev.hives.map(hh=>hh.id===h.id?{...hh,stickers:[...hh.stickers,{sid:stickerPick,x:stX,y:stY,rot:stRot,scale:stScale}]}:hh)})); tell(`Sticker slapped onto ${h.name}! ${STICKERS.find(s2=>s2.id===stickerPick)?.emoji}`); }
     else tell(`${h.name} (${h.theme}) — open Hives to sticker-bomb it!`); return; } }
   let best:{o:OwnedRec;d:number}|null=null;
   for(const o of S.owned){ const a=agentsRef.current.get(o.uid); if(!a)continue; const d=Math.hypot(a.x-x,a.y-y); if(d<38&&(!best||d<best.d))best={o,d}; }
   if(best){ setSelectedUid(best.o.uid); const a=agentsRef.current.get(best.o.uid)!; petCreature(best.o,a.x,a.y); return; }
   for(const p of S.patches){ const fx=p.x*1280; if(Math.abs(fx-x)<26&&y>210&&y<300){ setS(prev=>({...prev,patches:prev.patches.map(pp=>pp.id===p.id?{...pp,progress:Math.min(100,pp.progress+18)}:pp),honey:prev.honey+2})); particlesRef.current.push({x:fx,y:220,vy:-24,life:1,txt:'🐝💨',size:15}); tell(`${FLOWERS[p.flower]?.name} pollinated! +2 honey`); return; } }
   if(treatMode){ scatterTreats(x); return; }
   if(y>grassTop){ scatterTreats(x); }
 }
 function buyHelper(key:'broom'|'collector'|'sprinkler'){
   const costs={broom:400,collector:600,sprinkler:500}; const lvl=S.helpers[key]; const cost=costs[key]*(lvl+1);
   if(S.coins<cost){tell(`Need ${fmt(cost)} coins for this helper.`);return;}
   setS(prev=>({...prev,coins:prev.coins-cost,helpers:{...prev.helpers,[key]:prev.helpers[key]+1}})); tell('Helper hired! 🧹 They work forever, cozily.');
 }
 function craft(r:any){
   const c=r.cost; for(const k of Object.keys(c)){ if((S as any)[k]<(c as any)[k]){tell(`Need ${fmt((c as any)[k])} ${k} for ${r.name}.`);return;} }
   setS(prev=>{ const n={...prev}; for(const k of Object.keys(c))(n as any)[k]-=(c as any)[k]; n.pantry={...prev.pantry,[r.id]:(prev.pantry[r.id]||0)+1}; n.stats={...prev.stats,crafted:prev.stats.crafted+1}; return n; });
   tell(`Crafted ${r.emoji} ${r.name}! Find it in your pantry.`);
 }
 function usePantry(id:string){
   const n=S.pantry[id]||0; if(n<1)return;
   if(id==='spiced'){ setS(prev=>({...prev,pantry:{...prev.pantry,spiced:n-1},coins:prev.coins+500,stats:{...prev.stats,totalCoins:prev.stats.totalCoins+500}})); tell('Sold Spiced Clover Honey for 500 coins! 🍯'); }
   else if(id==='nectar'){ if(!selected){tell('Select a baby first.');return;} patchOwned(selected.uid,o=>({...o,ageSec:o.ageSec+1800})); setS(prev=>({...prev,pantry:{...prev.pantry,nectar:n-1}})); tell(`Growth Nectar! ${selected.name} aged 30 minutes 🌱`); }
   else if(id==='drizzle'){ setS(prev=>({...prev,pantry:{...prev.pantry,drizzle:n-1},luckUntil:Date.now()+10*60*1000})); tell('Prismatic Drizzle! 🌈 Shiny luck doubled for 10 min.'); }
   else if(id==='ambrosia'){ setS(prev=>({...prev,pantry:{...prev.pantry,ambrosia:n-1},ambrosiaUntil:Math.max(prev.ambrosiaUntil,Date.now())+3600*1000})); tell('Mythic Ambrosia infused! +50% all yields for 1h ✨'); }
   else if(id==='lovejam'){ tell('Love Jam is used below in Cozy Breeding!'); }
 }
 function doBreed(){
   const A=S.owned.find(o=>o.uid===breedA), B=S.owned.find(o=>o.uid===breedB);
   if(!A||!B){tell('Select two parent critters.');return;}
   if(stageOf(A)==='Baby'||stageOf(B)==='Baby'){tell('Babies need to grow up first (Adult+).');return;}
   const compatible=A.species===B.species || (CRITTERS[A.species]?.plan===CRITTERS[B.species]?.plan);
   if(!compatible){tell('Choose the same species (or same body-plan friends, e.g. two rabbits).');return;}
   if((S.pantry['lovejam']||0)<1){tell('Feed them a Love Jam first — craft it in the Kitchen! 🍓');return;}
   const babySpecies=Math.random()<.5?A.species:B.species; const variant=variantFromParents(A.variant,B.variant);
   const v2=flowerBonus(S).moonbell&&Math.random()<.25?'Rainbow':variant;
   setS(prev=>({...prev,pantry:{...prev.pantry,lovejam:(prev.pantry['lovejam']||0)-1},eggs:[...prev.eggs,{id:cid('egg'),species:babySpecies,variant:v2,hatchSec:120,parents:`${A.name} × ${B.name}`}],stats:{...prev.stats,bred:prev.stats.bred+1}}));
   tell('💗 Love birds! A cozy egg appeared — hatches in 2 min (watch the nest on the strip).');
   for(let i=0;i<10;i++)particlesRef.current.push({x:640+(Math.random()-.5)*80,y:220,vy:-20-Math.random()*20,life:1.6,txt:'💗',size:16});
 }
 function collectEgg(e:Egg){
   if(e.hatchSec>0){tell(`Egg is still cozy… ${Math.ceil(e.hatchSec)}s to go.`);return;}
   const rec=makeOwned('critter',e.species,e.variant); rec.ageSec=0; rec.name=`${CRITTERS[e.species]?.name.split(' ')[0]||'Baby'} Tot`;
   setS(prev=>({...prev,eggs:prev.eggs.filter(x=>x.id!==e.id),owned:[...prev.owned,rec],dexCritters:prev.dexCritters.includes(e.species)?prev.dexCritters:[...prev.dexCritters,e.species],stats:{...prev.stats,hatched:prev.stats.hatched+1}}));
   tell(`Hatched! 🐣 ${rec.name} the ${CRITTERS[e.species]?.name} (${e.variant})!`); setSelectedUid(rec.uid);
 }
 function questDone(id:string):boolean{
   switch(id){case 'q1':return S.patches.some(p=>FLOWERS[p.flower]?.name.includes('Lavender'))&&S.stats.totalHoney>=200;case 'q2':return S.owned.some(o=>o.kind==='critter'&&o.variant==='Pastel'&&(CRITTERS[o.species]?.archetype.includes('Bunny')));case 'q3':return S.owned.filter(o=>o.kind==='bee'&&o.head).length>=5;case 'q4':return S.stats.pets>=20;case 'q5':return S.patches.length>=5;case 'q6':return S.stats.totalCoins>=1000;case 'q7':return S.stats.crafted>=1;case 'q8':return S.owned.some(o=>hearts(o)>=3);default:return false;}
 }
 function claimQuest(id:string){
   if(S.claimedQ.includes(id)||!questDone(id))return;
   setS(prev=>{ let n={...prev,claimedQ:[...prev.claimedQ,id]};
     if(id==='q1')n={...n,accOwned:[...n.accOwned,...ACCESSORIES.slice(10,11).map(a=>a.id).filter(x=>!n.accOwned.includes(x))]};
     if(id==='q2')n={...n,honey:n.honey+150};
     if(id==='q3')n={...n,jelly:n.jelly+5};
     if(id==='q4')n={...n,stickerOwned:[...n.stickerOwned,...STICKERS.slice(20,22).map(s2=>s2.id).filter(x=>!n.stickerOwned.includes(x))]};
     if(id==='q5')n={...n,fluff:n.fluff+20};
     if(id==='q6')n={...n,stardust:n.stardust+10};
     if(id==='q7'){ const rec=makeOwned('bee',Math.floor(Math.random()*30)); n={...n,owned:[...n.owned,rec],dexBees:n.dexBees.includes(rec.species)?n.dexBees:[...n.dexBees,rec.species]}; }
     if(id==='q8')n={...n,jelly:n.jelly+3};
     return n;});
   tell('Postcard delivered! 📬 Reward claimed.');
 }
 function doPrestige(){
   const gain=prestigeGain(S.stats.totalCoins,S.migrations); if(gain<1){tell('Reach 50K total coins to migrate.');return;}
   const helperStart=S.prestige['helpers']||0;
   setS(prev=>({...prev,coins:320,honey:45,fluff:25,tokens:prev.tokens+gain,migrations:prev.migrations+1,zonesUnlocked:[0],activeZone:0,
     hives:prev.hives.slice(0,1).map(h=>({...h,zone:0})), patches:prev.patches.slice(0,3), stats:{...prev.stats,totalCoins:0,totalHoney:0},
     helpers:helperStart>0?{broom:helperStart,collector:0,sprinkler:0,autoRecycle:prev.helpers.autoRecycle}:prev.helpers, lastTick:Date.now()}));
   setConfirmPrestige(false); tell(`🌸 Golden Spring Migration! +${gain} Golden Honeycomb Tokens. Your Codex, friends & stickers came with you!`);
 }
 const gainPreview=prestigeGain(S.stats.totalCoins,S.migrations);
 const filteredOwned=S.owned.filter(o=>{ const def:any=o.kind==='bee'?BEES[o.species]:CRITTERS[o.species]; const q=search.toLowerCase();
   if(filterKind!=='all'&&filterKind!=='fav'&&o.kind!==filterKind)return false; if(filterVar!=='all'&&o.variant!==filterVar)return false;
   if(filterKind==='fav'&&!o.fav)return false;
   if(q&&!(o.name+' '+def.name+' '+o.trait+' '+o.variant).toLowerCase().includes(q))return false; return true; });

 return (<div className="app">
  {!S.hudHidden&&(<div className="topbar">
    <div className="logo">🐝 Tiny Apiary <small>· cozy desktop pasture</small></div>
    <span className="res">🪙 {fmt(S.coins)} <small>coins</small> <small className="mono">+{fmt(rates.coins)}/s</small></span>
    <span className="res">🍯 {fmt(S.honey)} <small>honey</small> <small className="mono">+{fmt(rates.honey)}/s</small></span>
    <span className="res">👑 {fmt(S.jelly)} <small>jelly</small></span>
    <span className="res">✨ {fmt(S.stardust)} <small>stardust</small></span>
    <span className="res">☁️ {fmt(S.fluff)} <small>fluff</small></span>
    {S.tokens>0&&<span className="res">⬡ {fmt(S.tokens)} <small>tokens</small></span>}
    <span className="res" title="Codex synergy">📖 ×{codexBonus(S).toFixed(2)}</span>
    <button className="btn small" onClick={()=>setDrawer(d=>!d)}>{drawer?'▼ Sanctuary':'▲ Open Sanctuary'}</button>
    <button className="btn small ghost" onClick={()=>setS(p=>({...p,hudHidden:true}))} title="Hide HUD — only grass, hives & friends remain">👁 Hide HUD</button>
    <span className="mini">Click friends to pet · click grass for treats 🍓 · {S.weather}</span>
  </div>)}
  {S.hudHidden&&<button className="btn small ghost" style={{position:'fixed',top:8,right:8,zIndex:20,opacity:.55}} onClick={()=>setS(p=>({...p,hudHidden:false}))}>👁 Show HUD</button>}

  <div className="stripWrap">
    <canvas ref={canvasRef} className="strip" onClick={onCanvasClick} title="Pet friends · collect coins · place stickers on hives"/>
    {!S.hudHidden&&(<div className="stripHud">
      <span className="hudChip">{ZONES[S.activeZone]?.emoji} {ZONES[S.activeZone]?.name} · 🐝{S.owned.filter(o=>o.kind==='bee').length} · 🐾{S.owned.filter(o=>o.kind==='critter').length} · {S.patches.length}🌸</span>
      <button className="hudChip" onClick={()=>{setTreatMode(t=>!t); tell(treatMode?'Treat mode off':'🍓 Treat mode: click the grass to scatter treats!');}} style={treatMode?{background:'#ffd6e7'}:{}}>{treatMode?'🍓 Treat Mode ON':'🍓 Treats'}</button>
      <button className="hudChip" onClick={()=>{setTab('packs');setDrawer(true);}}>🎁 Packs</button>
      <button className="hudChip" onClick={()=>{setTab('sanctuary');setDrawer(true);}}>🧺 Friends {selected?`· ${selected.name}`:''}</button>
      <button className="hudChip" onClick={()=>{setTab('studio');setDrawer(true);}}>🍅 {String(Math.floor(pomo.left/60)).padStart(2,'0')}:{String(pomo.left%60).padStart(2,'0')} {pomo.mode}</button>
      <select value={S.weather} onChange={e=>setS(p=>({...p,weather:e.target.value}))} style={{borderRadius:999,fontWeight:700}}>
        {['Sunny Meadow','Sunshower','Blossom Breeze','Firefly Evening','Rainbow After Rain'].map(w=><option key={w}>{w}</option>)}
      </select>
    </div>)}
    <button className="btn drawerToggle" onClick={()=>setDrawer(d=>!d)}>{drawer?'Close Sanctuary ▼':'▲ Sanctuary Drawer'}</button>
  </div>

  <div className={`drawer ${drawer?'':'closed'}`}>
    <div className="drawerHead">
      {[['packs','🎁 Packs'],['sanctuary','🧺 Sanctuary & Dress-Up'],['codex','📖 Stickerbook Codex'],['hives','🍯 Hives & Pastures'],['kitchen','🍓 Kitchen & Love'],['quests','📬 Postboard'],['prestige','🌸 Prestige'],['studio','🎨 Cozy Studio & Magic']].map(([k,label])=>(
        <button key={k} className={`tab ${tab===k?'on':''}`} onClick={()=>setTab(k)}>{label}</button>))}
      <span className="mini" style={{marginLeft:'auto'}}>Autosaves every 20s · offline up to 7 days · Eco {S.fps} FPS</span>
    </div>
    <div className="drawerBody">
    {tab==='packs'&&(<div>
      <h3 style={{marginTop:2}}>🎁 Booster Packs — coins & honey only, never real money</h3>
      <p className="mini">Duplicates sparkle into Royal Jelly / Stardust. Pity counter guarantees a Rare+ after {Math.max(18,Math.round(34*(1-(S.prestige['pity']||0)*0.12)))} pulls per pack. “Open ×50” is Fast Rip — instant, joyful.</p>
      <div className="grid">{PACKS.map(p=>{ const cur=(S as any)[p.cur]; const pity=S.pity[p.key]||0; const thr=Math.max(18,Math.round(34*(1-(S.prestige['pity']||0)*0.12)));
        return <div className="card" key={p.key}><div style={{fontSize:26}}>{p.emoji}</div><h4>{p.name}</h4><p>{p.desc} · {p.pool}</p>
        <p>Cost: <b>{fmt(p.cost)} {p.cur}</b> each · you have {fmt(cur)}</p>
        <div className="row" style={{margin:'6px 0'}}><span className="badge" style={{background:'#e0a02b'}}>Pity {pity}/{thr}</span><div style={{flex:1,height:8,background:'#f1e2b8',borderRadius:99}}><div style={{width:`${Math.min(100,pity/thr*100)}%`,height:'100%',background:'#ffb340',borderRadius:99}}/></div></div>
        <div className="row"><button className="btn small" disabled={cur<p.cost} onClick={()=>openPack(p.key,1)}>Open ×1</button><button className="btn small alt" disabled={cur<p.cost*10} onClick={()=>openPack(p.key,10)}>Open ×10</button><button className="btn small pink" disabled={cur<p.cost*50} onClick={()=>openPack(p.key,50)}>⚡ Fast Rip ×50</button></div>
        </div>;})}
      </div></div>)}
    {tab==='sanctuary'&&(<div>
      <div className="row" style={{marginBottom:10}}>
        <input type="text" placeholder="Search name, species, trait…" value={search} onChange={e=>setSearch(e.target.value)}/>
        <select value={filterKind} onChange={e=>setFilterKind(e.target.value)}><option value="all">All friends</option><option value="bee">🐝 Bees</option><option value="critter">🐾 Critters</option><option value="fav">⭐ Desk Buddies</option></select>
        <select value={filterVar} onChange={e=>setFilterVar(e.target.value)}><option value="all">All variants</option>{VARIANTS.map(v=><option key={v}>{v}</option>)}</select>
        <span className="mini">{filteredOwned.length} shown · {S.owned.length} owned · click a card to dress / pet / breed</span>
      </div>
      {selected&&(<div className="card" style={{marginBottom:10,borderColor:'#ff8fab'}}>
        <div className="row"><span style={{fontSize:30}}>{selected.kind==='bee'?BEES[selected.species]?.emoji:CRITTERS[selected.species]?.emoji}</span>
        <div><b>{selected.name}</b> <span className="mini">· {selected.kind==='bee'?BEES[selected.species]?.name:CRITTERS[selected.species]?.name} · {selected.variant}{selected.variant!=='Standard'?' '+VARIANT_EMOJI[selected.variant]:''} · {stageOf(selected)} · {'♥'.repeat(hearts(selected))}{hearts(selected)<10?'♡':''} ({hearts(selected)}/10)</span>
        <div className="mini">{selected.trait}: {TRAITS.find(t=>t.name===selected.trait)?.desc||''} · yield {fmt(yieldOf(selected))}/s base · age {fmtInt(selected.ageSec)}s {selected.joyUntil>Date.now()?'· 💛 Joy 2×!':''}</div></div></div>
        <div className="row" style={{marginTop:8}}>
          <label className="mini">🎩 Head <select value={selected.head||''} onChange={e=>patchOwned(selected.uid,o=>({...o,head:e.target.value||null}))}><option value="">— none —</option>{S.accOwned.map(id=>ACCESSORIES.find(a=>a.id===id)).filter(Boolean).filter(a=>a!.cat==='Head').map(a=><option key={a!.id} value={a!.id}>{a!.emoji} {a!.name}</option>)}</select></label>
          <label className="mini">🧣 Neck <select value={selected.neck||''} onChange={e=>patchOwned(selected.uid,o=>({...o,neck:e.target.value||null}))}><option value="">— none —</option>{S.accOwned.map(id=>ACCESSORIES.find(a=>a.id===id)).filter(Boolean).filter(a=>a!.cat==='Neck').map(a=><option key={a!.id} value={a!.id}>{a!.emoji} {a!.name}</option>)}</select></label>
          <label className="mini">🍯 Held <select value={selected.held||''} onChange={e=>patchOwned(selected.uid,o=>({...o,held:e.target.value||null}))}><option value="">— none —</option>{S.accOwned.map(id=>ACCESSORIES.find(a=>a.id===id)).filter(Boolean).filter(a=>a!.cat==='Held').map(a=><option key={a!.id} value={a!.id}>{a!.emoji} {a!.name}</option>)}</select></label>
          <button className="btn small pink" onClick={()=>{const a=agentsRef.current.get(selected.uid); petCreature(selected,a?.x||640,a?.y||220);}}>💗 Pet</button>
          <button className="btn small" onClick={()=>patchOwned(selected.uid,o=>({...o,fav:!o.fav}))}>{selected.fav?'⭐ Desk Buddy (pinned)':'☆ Pin as Desk Buddy'}</button>
          <label className="mini">Pasture <select value={selected.zone} onChange={e=>patchOwned(selected.uid,o=>({...o,zone:Number(e.target.value)}))}>{S.zonesUnlocked.map(z=><option key={z} value={z}>{ZONES[z].name}</option>)}</select></label>
          <button className="btn small ghost" onClick={()=>setBreedA(selected.uid)}>♥ Set as Parent A</button>
          <button className="btn small ghost" onClick={()=>setBreedB(selected.uid)}>♥ Set as Parent B</button>
        </div></div>)}
      <div className="grid">{filteredOwned.slice(0,120).map(o=>{const def:any=o.kind==='bee'?BEES[o.species]:CRITTERS[o.species]; const dup=S.owned.filter(x=>x.kind===o.kind&&x.species===o.species).length>1;
        return <div key={o.uid} className={`card ${selected?.uid===o.uid?'sel':''}`} onClick={()=>setSelectedUid(o.uid)} style={{cursor:'pointer'}}>
        <div className="row"><span style={{fontSize:24}}>{def.emoji}</span><div><b style={{fontSize:13}}>{o.name}</b><div className="mini">{def.name}</div></div>{o.variant==='Rainbow'&&<span className="badge rainbow">RAINBOW</span>}{dup&&<span className="badge" style={{background:'#c9a86a'}}>DUPE ×{S.owned.filter(x=>x.kind===o.kind&&x.species===o.species).length}</span>}</div>
        <p><span className="badge" style={{background:RARITY_COLOR[def.rarity as Rarity]}}>{def.rarity}</span> {o.variant} {VARIANT_EMOJI[o.variant]} · {stageOf(o)} · {'♥'.repeat(hearts(o))}</p>
        <p className="mini">{o.trait} · {o.head?'🎩':''}{o.held?'🍯':''}{o.neck?'🧣':''} {!o.head&&!o.held&&!o.neck?'no outfit yet':''} {o.fav?'⭐':''}</p></div>;})}
      </div>
      {filteredOwned.length>120&&<p className="mini">Showing first 120 — search to find a friend.</p>}
    </div>)}
    {tab==='codex'&&(<div>
      <h3 style={{marginTop:2}}>📖 Stickerbook Codex — every discovery is a permanent global bonus <span className="badge">now ×{codexBonus(S).toFixed(2)} honey & coins</span></h3>
      <div className="row" style={{marginBottom:10}}>
        {([['bees',`🐝 Bees ${S.dexBees.length}/156`],['critters',`🐾 Critters ${S.dexCritters.length}/84`],['acc',`🎩 Accessories ${S.accOwned.length}/132`],['stickers',`🌈 Stickers ${S.stickerOwned.length}/108`],['flowers',`🌸 Flowers ${new Set(S.patches.map(p=>p.flower)).size}/28 planted types`],['decor',`🛋️ Decor ${S.decorOwned.length}/64`]] as const).map(([k,label])=>(
          <button key={k} className={`btn small ${dexTab===k?'pink':'ghost'}`} onClick={()=>setDexTab(k as any)}>{label}</button>))}
        <input type="text" placeholder="Search codex…" value={dexQ} onChange={e=>setDexQ(e.target.value)}/>
      </div>
      <div className="dexGrid">
        {dexTab==='bees'&&BEES.filter(b=>!dexQ||b.name.toLowerCase().includes(dexQ.toLowerCase())).map(b=>{const got=S.dexBees.includes(b.id); return <div key={b.id} className={`dexCell ${got?'':'locked'}`}><div style={{fontSize:22}}>{got?b.emoji:'❓'}</div><b>{got?b.name:'???'}</b><div><span className="badge" style={{background:RARITY_COLOR[b.rarity]}}>{b.rarity}</span></div><div className="mini">{got?`${b.trait} · ${b.pack}`:'Keep opening packs…'}</div></div>;})}
        {dexTab==='critters'&&CRITTERS.filter(c=>!dexQ||c.name.toLowerCase().includes(dexQ.toLowerCase())).map(c=>{const got=S.dexCritters.includes(c.id); return <div key={c.id} className={`dexCell ${got?'':'locked'}`}><div style={{fontSize:22}}>{got?c.emoji:'❓'}</div><b>{got?c.name:'???'}</b><div><span className="badge" style={{background:RARITY_COLOR[c.rarity]}}>{c.rarity}</span></div><div className="mini">{got?c.trait:'Hatch, buy crates, breed…'}</div></div>;})}
        {dexTab==='acc'&&ACCESSORIES.filter(a=>!dexQ||a.name.toLowerCase().includes(dexQ.toLowerCase())).map(a=>{const got=S.accOwned.includes(a.id); return <div key={a.id} className={`dexCell ${got?'':'locked'}`}><div style={{fontSize:22}}>{got?a.emoji:'❓'}</div><b style={{fontSize:11}}>{got?a.name:'???'}</b><div className="mini">{got?`${a.cat} · ${a.rarity}`:'Accessory Pack'}</div></div>;})}
        {dexTab==='stickers'&&STICKERS.filter(a=>!dexQ||a.name.toLowerCase().includes(dexQ.toLowerCase())).map(a=>{const n=S.stickerOwned.filter(x=>x===a.id).length; const got=n>0; return <div key={a.id} className={`dexCell ${got?'':'locked'}`}><div style={{fontSize:22}}>{got?a.emoji:'❓'}</div><b style={{fontSize:11}}>{got?a.name:'???'}</b><div className="mini">{got?`${a.finish} · ${a.rarity} ×${n}`:'Sticker Pack'}</div></div>;})}
        {dexTab==='flowers'&&FLOWERS.filter(f=>!dexQ||f.name.toLowerCase().includes(dexQ.toLowerCase())).map(f=>{const planted=S.patches.filter(p=>p.flower===f.id).length; return <div key={f.id} className="dexCell"><div style={{fontSize:22}}>{f.emoji}</div><b>{f.name}</b><div className="mini">{f.flavor}<br/>{f.aura}<br/>{planted?`🌸 ×${planted} planted`:'not planted yet'}</div></div>;})}
        {dexTab==='decor'&&DECOR.filter(d=>!dexQ||d.name.toLowerCase().includes(dexQ.toLowerCase())).map(d=>{const got=S.decorOwned.includes(d.id); return <div key={d.id} className={`dexCell ${got?'':'locked'}`}><div style={{fontSize:22}}>{got?d.emoji:'❓'}</div><b style={{fontSize:11}}>{got?d.name:'???'}</b><div className="mini">{got?`Appeal +${d.appeal}`:'Sticker & Decor Pack / Studio'}</div></div>;})}
      </div>
    </div>)}
    {tab==='hives'&&(<div>
      <h3 style={{marginTop:2}}>🍯 Hives, Stickers & Pasture Zones</h3>
      <div className="row" style={{marginBottom:10}}>{ZONES.map((z,i)=>{const unlocked=S.zonesUnlocked.includes(i); return <button key={z.name} className={`btn small ${S.activeZone===i?'pink':unlocked?'alt':'ghost'}`} onClick={()=>{ if(unlocked)setS(p=>({...p,activeZone:i})); else if(S.coins>=z.cost){setS(p=>({...p,coins:p.coins-z.cost,zonesUnlocked:[...p.zonesUnlocked,i],activeZone:i})); tell(`Unlocked ${z.name}! 🌸 Background pastures keep earning too.`);} else tell(`Need ${fmt(z.cost)} coins for ${z.name}.`); }}>
        {z.emoji} {z.name} {unlocked?(S.activeZone===i?'· viewing':'· visit'):z.cost?`🔒 ${fmt(z.cost)}🪙`:'default'} <span className="mini">cap {z.cap} · hives {z.hives}</span></button>;})}
      </div>
      <div className="grid">{S.hives.filter(h=>h.zone===S.activeZone).map(h=>(
        <div key={h.id} className={`card ${selectedHive===h.id?'sel':''}`}>
          <h4>{h.name} <span className="mini">{h.stickers.length} stickers</span></h4>
          <p>{h.theme} · Zone: {ZONES[h.zone]?.name}</p>
          <label className="mini">Roof & wood <input type="color" value={h.color} onChange={e=>setS(p=>({...p,hives:p.hives.map(x=>x.id===h.id?{...x,color:e.target.value}:x)}))}/></label>
          <div style={{marginTop:6}}><label className="mini">Theme <select value={h.theme} onChange={e=>setS(p=>({...p,hives:p.hives.map(x=>x.id===h.id?{...x,theme:e.target.value}:x)}))}>{HIVE_THEMES.map(t=><option key={t}>{t}</option>)}</select></label></div>
          <div className="row" style={{marginTop:6}}><button className="btn small" onClick={()=>setSelectedHive(h.id)}>Select hive</button><button className="btn small ghost" onClick={()=>setS(p=>({...p,hives:p.hives.map(x=>x.id===h.id?{...x,name:x.name.startsWith('★')?x.name.slice(1):'★ '+x.name}:x)}))}>★ Favorite name</button></div>
          <div style={{fontSize:18,marginTop:6}}>{h.stickers.slice(-12).map((st,i)=><span key={i} title={STICKERS.find(x=>x.id===st.sid)?.name}>{STICKERS.find(x=>x.id===st.sid)?.emoji}</span>)}</div>
        </div>))}
      </div>
      <div className="card" style={{marginTop:12}}>
        <h4>🌈 Sticker Bomb — pick a sticker, tune it, then click the hive on the strip!</h4>
        <div className="row"><select value={stickerPick} onChange={e=>setStickerPick(e.target.value)}>{S.stickerOwned.map(id=>STICKERS.find(s2=>s2.id===id)).filter(Boolean).map(s2=><option key={s2!.id} value={s2!.id}>{s2!.emoji} {s2!.name} ({s2!.finish})</option>)}</select>
        <label className="mini">X <input type="range" min={0} max={1} step={.05} value={stX} onChange={e=>setStX(+e.target.value)}/></label>
        <label className="mini">Y <input type="range" min={0} max={1} step={.05} value={stY} onChange={e=>setStY(+e.target.value)}/></label>
        <label className="mini">Rotate <input type="range" min={-1.2} max={1.2} step={.1} value={stRot} onChange={e=>setStRot(+e.target.value)}/></label>
        <label className="mini">Scale <input type="range" min={.6} max={2.2} step={.1} value={stScale} onChange={e=>setStScale(+e.target.value)}/></label>
        <button className="btn small pink" onClick={()=>{ const h=S.hives.find(x=>x.id===selectedHive)||S.hives[0]; if(!h)return; setS(p=>({...p,hives:p.hives.map(x=>x.id===h.id?{...x,stickers:[...x.stickers,{sid:stickerPick,x:stX,y:stY,rot:stRot,scale:stScale}]}:x)})); tell(`Sticker added to ${h.name}!`);}}>Slap it on selected hive</button>
        <button className="btn small ghost" onClick={()=>setS(p=>({...p,hives:p.hives.map(x=>x.id===selectedHive?{...x,stickers:x.stickers.slice(0,-1)}:x)}))}>Undo last</button></div>
        <p className="mini">Or: select a hive above, then click it directly on the pasture strip — it uses these settings.</p>
      </div>
      <div className="card" style={{marginTop:10}}><h4>Build a Hive</h4><p className="mini">Capacity in {ZONES[S.activeZone].name}: {S.hives.filter(h=>h.zone===S.activeZone).length} / {ZONES[S.activeZone].hives} hives · each hive homes up to 12 bees in your build planning (strip shows your favourites).</p>
      <button className="btn small" onClick={()=>{ const zone=S.activeZone; const here=S.hives.filter(h=>h.zone===zone).length; const cost=500*(here+1)*(zone+1); if(here>=ZONES[zone].hives){tell('This pasture is full of hives — unlock the next zone!');return;} if(S.coins<cost){tell(`Need ${fmt(cost)} coins.`);return;} const nh:Hive={id:cid('h'),name:`Hive ${String.fromCharCode(65+S.hives.length)}`,color:'#ffb340',theme:'Classic Wood',zone,stickers:[]}; setS(p=>({...p,coins:p.coins-cost,hives:[...p.hives,nh]})); setSelectedHive(nh.id); tell(`Built ${nh.name}! 🐝`); }}>Build hive here</button></div>
    </div>)}
    {tab==='kitchen'&&(<div>
      <h3 style={{marginTop:2}}>🍓 Honey Wagon Kitchen & Love Treats</h3>
      <p className="mini">{S.luckUntil>Date.now()?`🌈 Prismatic Drizzle active (${Math.ceil((S.luckUntil-Date.now())/60000)}m) · `:''}{S.ambrosiaUntil>Date.now()?`✨ Ambrosia active (${Math.ceil((S.ambrosiaUntil-Date.now())/60000)}m) · `:''}Pantry: {Object.entries(S.pantry).filter(([,n])=>n>0).map(([k,n])=>`${k} ×${n}`).join(' · ')||'empty — craft something sweet!'}</p>
      <div className="grid">{RECIPES.map(r=><div className="card" key={r.id}><div style={{fontSize:24}}>{r.emoji}</div><h4>{r.name}</h4><p>{r.desc}</p><p className="mini">Cost: {Object.entries(r.cost).map(([k,v])=>`${v} ${k}`).join(' + ')}</p>
        <div className="row"><button className="btn small" onClick={()=>craft(r)}>Craft ({S.pantry[r.id]||0})</button>{(S.pantry[r.id]||0)>0&&r.id!=='lovejam'&&<button className="btn small pink" onClick={()=>usePantry(r.id)}>Use</button>}{r.id==='lovejam'&&(S.pantry[r.id]||0)>0&&<span className="badge">ready below ↓</span>}</div></div>)}
      </div>
      <div className="card" style={{marginTop:12}}><h4>💗 Cozy Breeding — Love Jam & a Happy Hop Dance</h4>
        <p className="mini">Pick two adults (same species, or same body-plan e.g. Bunny + Sea Bunny). Offspring may inherit Pastel/Piebald/Albino/Golden — or mutate to Rainbow (Moonbells help!). Eggs hatch on the strip nest in 2 minutes.</p>
        <div className="row">
          <select value={breedA} onChange={e=>setBreedA(e.target.value)}><option value="">Parent A…</option>{S.owned.filter(o=>o.kind==='critter').map(o=><option key={o.uid} value={o.uid}>{o.name} · {CRITTERS[o.species]?.name} · {stageOf(o)} · {o.variant}</option>)}</select>
          <span>💗</span>
          <select value={breedB} onChange={e=>setBreedB(e.target.value)}><option value="">Parent B…</option>{S.owned.filter(o=>o.kind==='critter').map(o=><option key={o.uid} value={o.uid}>{o.name} · {CRITTERS[o.species]?.name} · {stageOf(o)} · {o.variant}</option>)}</select>
          <button className="btn pink" onClick={doBreed}>🍓 Feed Love Jam & Breed</button>
        </div>
        {S.eggs.length>0&&<div className="row" style={{marginTop:10}}>{S.eggs.map(e=><div key={e.id} className="card" style={{minWidth:170}}><div style={{fontSize:24}}>{e.hatchSec<=0?'🐣':'🥚'}</div><b>{CRITTERS[e.species]?.name}</b> <span className="badge">{e.variant}</span><div className="mini">{e.parents}<br/>{e.hatchSec<=0?'Ready to hatch! Click Collect.':`Hatching in ${Math.ceil(e.hatchSec)}s`}</div><button className="btn small" disabled={e.hatchSec>0} onClick={()=>collectEgg(e)}>Collect baby</button></div>)}</div>}
      </div>
    </div>)}
    {tab==='quests'&&(<div><h3 style={{marginTop:2}}>📬 Village Postboard — gentle orders, no timers, no fail states</h3>
      <div className="grid">{QUEST_DEFS.map(q=>{const done=questDone(q.id); const claimed=S.claimedQ.includes(q.id); return <div className="card" key={q.id}><h4>{claimed?'✅':done?'📬':'📌'} {q.name}</h4><p>{q.desc}</p><p className="mini">Reward: {q.reward}</p><button className="btn small" disabled={!done||claimed} onClick={()=>claimQuest(q.id)}>{claimed?'Claimed with thanks':'Deliver & claim'}</button></div>;})}</div></div>)}
    {tab==='prestige'&&(<div><h3 style={{marginTop:2}}>🌸 Golden Spring Migration (Prestige)</h3>
      <p className="mini">Reset coins, unbanked honey and pasture expansion. <b>Never</b> lose your Codex, bees, critters, accessories, stickers, decor or themes — they migrate safely in the Sanctuary Vault.</p>
      <div className="card"><p>Into the Constellation: <b>{S.migrations}</b> migrations · Banked tokens: <b>⬡ {fmt(S.tokens)}</b> · Next migration yields <b>+{gainPreview} tokens</b> <span className="mini">(needs 50K total coins this run; you have {fmt(S.stats.totalCoins)})</span></p>
      <button className="btn pink" disabled={gainPreview<1} onClick={()=>setConfirmPrestige(true)}>🌸 Migrate for +{gainPreview} tokens</button></div>
      <div className="grid" style={{marginTop:10}}>{PRESTIGE_TREE.map(t=>{const lvl=S.prestige[t.id]||0; const cost=(lvl+1)*3; return <div className="card" key={t.id}><h4>👑 {t.name}</h4><p>{t.desc}</p><p className="mini">Rank {lvl}/{t.max} · next: {cost} tokens</p><div className="row">{Array.from({length:t.max}).map((_,i)=><span key={i} style={{color:i<lvl?'#ffb340':'#ddd',fontSize:16}}>★</span>)}</div><button className="btn small" disabled={lvl>=t.max||S.tokens<cost} onClick={()=>setS(p=>({...p,tokens:p.tokens-cost,prestige:{...p.prestige,[t.id]:(p.prestige[t.id]||0)+1}}))}>Invest {cost} ⬡</button></div>;})}</div>
      <div className="card" style={{marginTop:10}}><h4>🌟 Zenith Endgame</h4><p className="mini">Complete the Rainbow & Golden Living Dex (Codex), max the Queen Bee Constellation over several migrations, craft Mythic Ambrosia, and unlock Celestial bees (the top of the Crystal/Royal pools). Decorate all 6 pastures into living dioramas.</p></div>
    </div>)}
    {tab==='studio'&&(<div>
      <h3 style={{marginTop:2}}>🎨 Cozy Studio — flowers, decor, magic helpers, sound & study</h3>
      <div className="grid">
        <div className="card"><h4>🌸 Plant Flowers (synergy bridge)</h4><p className="mini">Bees pollinate them; pollinated blooms boost nearby income & change honey flavour. Lavender boosts wool-coins, Moonbells boost Rainbow breeding.</p>
          <div style={{maxHeight:230,overflow:'auto',display:'grid',gap:6}}>{FLOWERS.map(f=>{const n=S.patches.filter(p=>p.flower===f.id).length; return <div key={f.id} className="row" style={{justifyContent:'space-between'}}><span style={{fontSize:12}}>{f.emoji} <b>{f.name}</b> <span className="mini">{f.flavor} · {f.aura} · ×{n}</span></span><button className="btn small" onClick={()=>{ if(S.patches.length>=18){tell('18 flower patches max — cozy abundance!');return;} if(S.coins<f.cost){tell(`Need ${fmt(f.cost)} coins.`);return;} setS(p=>({...p,coins:p.coins-f.cost,patches:[...p.patches,{id:cid('p'),flower:f.id,x:.12+Math.random()*.76,progress:10}]})); tell(`Planted ${f.name}! 🌸`); }}>Plant {fmt(f.cost)}🪙</button></div>;})}</div>
          <p className="mini">Patches: {S.patches.length}/18 · Cycles completed: {S.stats.flowerCycles}</p></div>
        <div className="card"><h4>🛋️ Yard Decor (Cozy Appeal {(decorAppeal(S)*100-100).toFixed(1)}%)</h4>
          <div className="row" style={{marginBottom:8}}><button className="btn small alt" onClick={()=>{ const d=DECOR[Math.floor(Math.random()*DECOR.length)]; if(S.coins<d.cost){tell(`Need ${fmt(d.cost)} coins.`);return;} setS(p=>({...p,coins:p.coins-d.cost,decorOwned:p.decorOwned.includes(d.id)?p.decorOwned:[...p.decorOwned,d.id],decorPlaced:[...p.decorPlaced,{id:cid('pd'),decor:d.id,x:.1+Math.random()*.8}]})); tell(`Placed ${d.emoji} ${d.name}!`); }}>🎲 Buy & place random decor</button></div>
          <div style={{maxHeight:200,overflow:'auto',display:'grid',gap:6}}>{DECOR.slice(0,24).map(d=>{const owned=S.decorOwned.includes(d.id); const placed=S.decorPlaced.filter(x=>x.decor===d.id).length; return <div key={d.id} className="row" style={{justifyContent:'space-between'}}><span style={{fontSize:12}}>{d.emoji} {d.name} <span className="mini">appeal +{d.appeal}{placed?` · placed ×${placed}`:''}</span></span>{owned?<button className="btn small ghost" onClick={()=>setS(p=>({...p,decorPlaced:[...p.decorPlaced,{id:cid('pd'),decor:d.id,x:.1+Math.random()*.8}]}))}>Place</button>:<button className="btn small" onClick={()=>{if(S.coins<d.cost){tell(`Need ${fmt(d.cost)} coins.`);return;} setS(p=>({...p,coins:p.coins-d.cost,decorOwned:[...p.decorOwned,d.id],decorPlaced:[...p.decorPlaced,{id:cid('pd'),decor:d.id,x:.1+Math.random()*.8}]}));}}>Buy {fmt(d.cost)}🪙</button>}</div>;})}</div>
          <p className="mini">All 64 decor pieces live in the Sticker & Decor Pack too.</p></div>
        <div className="card"><h4>🧹 Magic Helpers & Automation</h4>
          {([['broom','🧹 Magic Floating Broom','Sweeps leaves → fluff & coins'],['collector','✨ Bumble Collector Sprite','Gently scoops dropped coins & honey'],['sprinkler','💧 Auto-Feeder & Dew Sprinkler','Waters flowers 2×, feeds friends']] as const).map(([k,label,desc])=>{ const key=k as 'broom'|'collector'|'sprinkler'; const lvl=S.helpers[key]; const cost=(key==='broom'?400:key==='collector'?600:500)*(lvl+1); return <div key={k} style={{marginBottom:8}}><b style={{fontSize:13}}>{label}</b> <span className="badge">Lv {lvl}</span><div className="mini">{desc}</div><button className="btn small" onClick={()=>buyHelper(key)}>Hire/upgrade · {fmt(cost)}🪙</button></div>;})}
          <label className="mini"><input type="checkbox" checked={S.helpers.autoRecycle} onChange={e=>setS(p=>({...p,helpers:{...p.helpers,autoRecycle:e.target.checked}}))}/> Auto-Recycle: convert surplus Commons (beyond 3) into Royal Jelly & Stardust</label>
          <p className="mini">Helpers work offline too — the Morning Report includes their trickle.</p></div>
        <div className="card"><h4>🍅 Study Buddy Pomodoro</h4><p className="pomo" style={{fontSize:30,margin:'4px 0'}}>{String(Math.floor(pomo.left/60)).padStart(2,'0')}:{String(pomo.left%60).padStart(2,'0')}</p><p className="mini">{pomo.mode==='focus'?'25m Focus — finish for a free Accessory Pack! 🎁':'5m Break — stretch & look at your bees ☀️'}</p>
          <div className="row"><button className="btn small" onClick={()=>setPomo(p=>({...p,running:!p.running}))}>{pomo.running?'Pause':'Start'}</button><button className="btn small ghost" onClick={()=>setPomo({mode:'focus',left:25*60,running:false})}>Reset 25/5</button><button className="btn small ghost" onClick={()=>setPomo(p=>({...p,left:2}))}>Skip to end (demo)</button></div></div>
        <div className="card"><h4>🎵 Cozy Audio Mixer</h4>
          <label className="mini"><input type="checkbox" checked={audio.on} onChange={e=>setAudio(a=>({...a,on:e.target.checked}))}/> Sound on (WebAudio, generated live — no files)</label>
          {([['rain','🌧 Gentle Rain'],['buzz','🐝 Buzzing Meadow'],['music','🎸 Kalimba plucks (volume/tone)']] as const).map(([k,label])=>(<div key={k} className="row" style={{marginTop:6}}><span className="mini" style={{width:170}}>{label}</span><input type="range" min={0} max={1} step={.05} value={(audio as any)[k]} onChange={e=>setAudio(a=>({...a,[k]:+e.target.value}))}/></div>))}
          <p className="mini">Pet a friend to hear a soft chime. Silence Mode = sound off.</p>
          <div style={{marginTop:10}}><b style={{fontSize:13}}>🌤 Weather & Time</b><div className="row" style={{marginTop:4}}>
            <select value={S.weather} onChange={e=>setS(p=>({...p,weather:e.target.value}))}>{['Sunny Meadow','Sunshower','Blossom Breeze','Firefly Evening','Rainbow After Rain'].map(w=><option key={w}>{w}</option>)}</select>
            <select value={S.timeLock} onChange={e=>setS(p=>({...p,timeLock:e.target.value}))}><option value="auto">🕰 Sync system clock</option><option value="dawn">🌅 Dawn</option><option value="day">☀️ Noon</option><option value="golden">🌇 Golden Hour</option><option value="night">🌙 Starlight</option></select></div>
            <p className="mini">Sunshower: flowers 2× · Blossom Breeze: petal coins · Firefly Evening: night bees · Rainbow After Rain: luck & breeding sparkle.</p></div></div>
        <div className="card"><h4>⚙️ Performance & Save</h4>
          <p className="mini">Eco / Study FPS:</p><div className="row">{[15,30,60].map(f=><button key={f} className={`btn small ${S.fps===f?'pink':'ghost'}`} onClick={()=>setS(p=>({...p,fps:f}))}>{f} FPS</button>)}</div>
          <p className="mini" style={{marginTop:8}}>Designed for 10h alongside work apps: pooled particles/coins, capped on-strip friends, tick is 1/s math. Auto-save every 20s + on close.</p>
          <div className="row"><button className="btn small" onClick={()=>{localStorage.setItem(LS,JSON.stringify({...S,lastTick:Date.now()}));tell('Saved! 💾');}}>Save now</button>
          <button className="btn small ghost" onClick={()=>{try{localStorage.setItem(LSB,localStorage.getItem(LS)||JSON.stringify(S));tell('Backup slot written 💾');}catch{tell('Backup failed — storage full?');}}}>Write backup slot</button>
          <button className="btn small ghost" onClick={()=>{const b=localStorage.getItem(LSB); if(!b){tell('No backup yet.');return;} try{setS(mergeSave(JSON.parse(b)));tell('Backup loaded! 🌱');}catch{tell('Backup unreadable.');}}}>Load backup</button></div>
          <div style={{marginTop:10}}><button className="btn small alt" onClick={()=>{setShowImport(s2=>!s2); setImportStr(exportSave({...S,lastTick:Date.now()}));}}>Export / Import save string</button>
          {showImport&&<div style={{marginTop:8}}><textarea style={{width:'100%',height:80}} value={importStr} onChange={e=>setImportStr(e.target.value)} placeholder="Paste a save string…"/><div className="row"><button className="btn small" onClick={()=>{navigator.clipboard?.writeText(importStr);tell('Copied save string 📋');}}>Copy export</button><button className="btn small pink" onClick={()=>{try{const data=importSave(importStr); if(!data||typeof data!=='object'||!data.owned)throw new Error('bad'); setS(mergeSave(data)); tell('Save imported! Welcome back 🌸');}catch{tell('That save string could not be read.');}}}>Import this string</button></div></div>}</div>
          <p className="mini" style={{marginTop:8}}>Desktop wrap: this web build is the strip — wrap with Tauri/Electron for a true always-on-bottom window (see README).</p></div>
      </div>
    </div>)}
    </div>
  </div>

  {toast&&<div className="toast">{toast}</div>}
  {report&&(<div className="modalBack" onClick={()=>setReport(null)}><div className="modal" onClick={e=>e.stopPropagation()} style={{maxWidth:460,textAlign:'center'}}>
    <div style={{fontSize:34}}>🌅</div><h2 style={{margin:'4px 0'}}>Morning Report!</h2>
    <p className="mini">While your PC was off for <b>{fmt(report.seconds/3600)} hours</b>, your bees & friends kept cozy:</p>
    <div className="card" style={{textAlign:'left',margin:'10px 0'}}>
      <p>🪙 <b>+{fmt(report.coins)}</b> Meadow Coins scampered in</p><p>🍯 <b>+{fmt(report.honey)}</b> honey jars filled ({report.flavor})</p>
      <p>☁️ +{fmt(report.fluff)} fluff gathered · 🌸 {report.flowerCycles} flower cycles bloomed</p><p>🌱 Babies grew by {fmt(report.growthSec/60)} minutes</p>
    </div><p className="mini">Safe: capped at 7 days banked. Everyone is happy, fed and exactly where you left them. 💛</p>
    <button className="btn" onClick={()=>setReport(null)}>Good morning! ☀️</button></div></div>)}
  {packResults&&(<div className="modalBack" onClick={()=>setPackResults(null)}><div className="modal" onClick={e=>e.stopPropagation()}>
    <h2 style={{marginTop:0}}>{packTitle}</h2><p className="mini">{packResults.filter(r=>r.isNew).length} new discoveries! Duplicates already converted to jelly / stardust / coins.</p>
    <div className="packStage">{packResults.slice(0,80).map((r,i)=><div key={i} className="packItem"><div style={{fontSize:26}}>{r.emoji}</div><b style={{fontSize:12}}>{r.label}</b><div className="mini">{r.detail}</div>{r.isNew&&<span className="badge new">NEW!</span>}</div>)}</div>
    {packResults.length>80&&<p className="mini">…and {packResults.length-80} more sparkles in your Sanctuary.</p>}
    <div className="row" style={{marginTop:12}}><button className="btn" onClick={()=>setPackResults(null)}>Add to Sanctuary & dress them up 🎩</button><button className="btn ghost" onClick={()=>{setPackResults(null);setTab('sanctuary');}}>Open Sanctuary</button></div>
  </div></div>)}
  {confirmPrestige&&(<div className="modalBack" onClick={()=>setConfirmPrestige(false)}><div className="modal" onClick={e=>e.stopPropagation()} style={{maxWidth:460}}>
    <h2 style={{marginTop:0}}>🌸 Golden Spring Migration?</h2><p>Your pasture will bloom anew: coins, honey and zones reset — but <b>all</b> bees, critters, accessories, stickers, decor, themes and Codex progress migrate safely. You gain <b>+{gainPreview} Golden Honeycomb Tokens</b>.</p>
    <div className="row"><button className="btn pink" onClick={doPrestige}>Migrate! 🌸</button><button className="btn ghost" onClick={()=>setConfirmPrestige(false)}>Stay cozy here</button></div></div></div>)}
 </div>);
}