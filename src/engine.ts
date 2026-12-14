import { BEES, CRITTERS, ACCESSORIES, STICKERS, VARIANTS, VARIANT_MULT, RARITY_MULT, type Variant, type Rarity } from './data';

export function fmt(n:number):string{
 if(!isFinite(n)) return '∞';
 if(n<1000) return String(Math.floor(n*10)/10).replace(/\.0$/,'');
 const suf=['K','M','B','T','Qa','Qi','Sx','Sp','Oc','No','Dc'];let v=n;let i=-1;
 while(v>=1000&&i<suf.length-1){v/=1000;i++}
 return (v>=100?String(Math.floor(v)):v.toFixed(v>=10?1:2).replace(/\.?0+$/,''))+' '+suf[i];
}
export function fmtInt(n:number){return fmt(Math.floor(n))}
let uidC=Date.now()%100000;
export function uid(){return 'u'+(++uidC)+'_'+Math.floor(Math.random()*1e6).toString(36)}
export function rollVariant(luckBoost=1, rainbowBoost=0):Variant{
 // weights; luckBoost scales non-standard
 const w=[62,18*luckBoost,10*luckBoost,5*luckBoost,4*luckBoost,(1+rainbowBoost)*luckBoost];
 const tot=w.reduce((a,b)=>a+b,0);let r=Math.random()*tot;
 for(let i=0;i<6;i++){r-=w[i];if(r<=0)return VARIANTS[i]}
 return 'Standard';
}
export function variantFromParents(a:Variant,b:Variant):Variant{
 const rank=(v:Variant)=>VARIANTS.indexOf(v);
 const boost=1+(rank(a)+rank(b))*0.35;
 let v=rollVariant(boost, boost*0.4);
 // inheritance chance: keep better parent variant 35%
 if(Math.random()<0.35) v=rank(a)>=rank(b)?a:b;
 return v;
}
export interface OwnedRec{uid:string;kind:'bee'|'critter';species:number;name:string;variant:Variant;trait:string;bond:number;ageSec:number;head:string|null;held:string|null;neck:string|null;fav:boolean;zone:number;joyUntil:number;bornAt:number}
const NAMES=['Pip','Momo','Bibi','Sunny','Pudding','Mochi','Clover','Waffle','Nori','Petal','Bumble','Tofu','Miso','Peanut','Biscuit','Sorbet','Maple','Custard','Pudding','Noodle','Bubbles','Wren','Tansy','Mabel','Oat','Juniper','Suki','Miso','Poko','Lulu'];
export function makeOwned(kind:'bee'|'critter',species:number,variant?:Variant,luckBoost=1,rainbowBoost=0):OwnedRec{
 const def:any=kind==='bee'?BEES[species]:CRITTERS[species];
 return {uid:uid(),kind,species,name:def?`${NAMES[Math.floor(Math.random()*NAMES.length)]} ${def.name.split(' ')[0]}`:'Friend',variant:variant||rollVariant(luckBoost,rainbowBoost),trait:def?.trait||'Nap Lover',bond:1,ageSec:kind==='bee'?3600:Math.floor(Math.random()*90),head:null,held:null,neck:null,fav:false,zone:0,joyUntil:0,bornAt:Date.now()};
}
export function stageOf(o:OwnedRec):string{if(o.ageSec<60)return'Baby';if(o.ageSec<300)return'Juvenile';if(o.ageSec<1800)return'Adult';return'Elder Legend'}
export function stageMult(o:OwnedRec):number{const s=stageOf(o);return s==='Baby'?0.4:s==='Juvenile'?0.7:s==='Adult'?1:1.8}
export function bondMult(o:OwnedRec):number{return 1+(Math.min(10,o.bond)-1)*0.08}
export function yieldOf(o:OwnedRec):number{
 const def:any=o.kind==='bee'?BEES[o.species]:CRITTERS[o.species];if(!def)return 0;
 return def.base*VARIANT_MULT[o.variant]*RARITY_MULT[def.rarity as Rarity]*stageMult(o)*bondMult(o);
}
export function rollWeighted<T>(items:T[],weight:(t:T)=>number):T{
 const tot=items.reduce((s,t)=>s+weight(t),0);let r=Math.random()*tot;
 for(const t of items){r-=weight(t);if(r<=0)return t}return items[items.length-1];
}
export const rarityWeight=(r:Rarity)=>({Common:100,Uncommon:42,Rare:16,Epic:6,Legendary:2,Mythic:0.7} as Record<Rarity,number>)[r];

// Offline deterministic simulation: pure math, capped, returns gains. No per-second loop over huge spans.
export function simulateOffline(opts:{seconds:number;coinsPerSec:number;honeyPerSec:number;ownedCount:number;beeCount:number;growthPerSec:number;flowerCycles:number;idleBonus:number}){
 const secs=Math.min(7*24*3600,Math.max(0,Math.floor(opts.seconds)));
 const eff=secs*(1+opts.idleBonus);
 return {seconds:secs,coins:opts.coinsPerSec*eff,honey:opts.honeyPerSec*eff,fluff:Math.floor(eff/18)*opts.ownedCount*0.2,growthSec:secs*0.5,flowerCycles:Math.floor(eff/240)*Math.max(1,opts.flowerCycles)};
}
export function prestigeGain(totalCoins:number,migrations:number):number{
 if(totalCoins<50000)return 0;
 return Math.floor(Math.pow(Math.log10(totalCoins/50000+1),1.6)*8)+migrations*2;
}
export function exportSave(s:any):string{try{return btoa(unescape(encodeURIComponent(JSON.stringify(s))))}catch{return JSON.stringify(s)}}
export function importSave(str:string):any{try{return JSON.parse(decodeURIComponent(escape(atob(str.trim()))))}catch{return JSON.parse(str)}}
export { ACCESSORIES, STICKERS };