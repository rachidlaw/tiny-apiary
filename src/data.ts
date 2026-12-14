export type Rarity='Common'|'Uncommon'|'Rare'|'Epic'|'Legendary'|'Mythic';
export type Variant='Standard'|'Pastel'|'Piebald'|'Albino'|'Golden'|'Rainbow';
export const VARIANTS:Variant[]=['Standard','Pastel','Piebald','Albino','Golden','Rainbow'];
export const VARIANT_MULT:Record<Variant,number>={Standard:1,Pastel:1.2,Piebald:1.35,Albino:1.5,Golden:2,Rainbow:3.5};
export const VARIANT_EMOJI:Record<Variant,string>={Standard:'',Pastel:'🌸',Piebald:'🐄',Albino:'🤍',Golden:'✨',Rainbow:'🌈'};
export const TRAITS=[
 {name:'Pollen Hoarder',desc:'+20% Honey from Sunflowers'},
 {name:'Nap Lover',desc:'Generates coins even while sleeping'},
 {name:'Social Butterfly',desc:'+5% yield per nearby friend'},
 {name:'Queen\u2019s Guard',desc:'Boosts adjacent hives'},
 {name:'Early Bird',desc:'+15% dawn pollination'},
 {name:'Flower Whisperer',desc:'Flowers grow 25% faster'},
 {name:'Cuddle Magnet',desc:'Bond gains doubled'},
 {name:'Lucky Sparkle',desc:'+10% shiny variant luck'},
 {name:'Honey Dripper',desc:'+15% honey, drips sparkles'},
 {name:'Cloud Napper',desc:'Extra coins while snoozing'},
 {name:'Berry Sniffer',desc:'Finds bonus berries & dew'},
 {name:'Waggle Dancer',desc:'Bees: +18% pollination speed'},
 {name:'Cozy Burrower',desc:'+12% coins near decor'},
 {name:'Moonlit Singer',desc:'+30% at night'},
 {name:'Rainbow Dreamer',desc:'Breeding rainbow odds up'},
 {name:'Storyteller',desc:'+8% all yields in Codex synergy'},
] as const;
export const RARITY_MULT:Record<Rarity,number>={Common:1,Uncommon:1.6,Rare:2.6,Epic:4.5,Legendary:8,Mythic:14};
export const RARITY_COLOR:Record<Rarity,string>={Common:'#9aa78f',Uncommon:'#6fbf6a',Rare:'#4aa3df',Epic:'#a86fe0',Legendary:'#ffb340',Mythic:'#ff5fa2'};

function rng(seed:number){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const pick=(r:()=>number,a:readonly string[]|string[])=>a[Math.floor(r()*a.length)];

export interface BeeDef{id:number;name:string;rarity:Rarity;trait:string;pack:string;hue:number;base:number;emoji:string}
const BEE_A=['Meadow','Clover','Honey','Sunbeam','Blossom','Dewdrop','Amber','Velvet','Willow','Primrose','Bramble','Goldenrod','Linden','Poppy','Tansy','Borage','Saffron','Marigold','Jasmine','Heather'];
const BEE_B=['Bee','Bumble','Buzz','Moth','Sprite','Dancer','Keeper','Wisp','Drifter','Sipper','Hummer','Glowbee','Petal','Nomad','Warden'];
const BEE_C=['',' II',' the Gentle',' of Dawn',' of Dusk',' the Sleepy',' the Bright',' the Round',' Minor',' Major'];
const BEE_PACKS=['Meadow Pack','Blossom Pack','Nightfall Pack','Crystal Pack','Royal Pack'] as const;
function beeRarity(i:number):Rarity{if(i>=154)return'Mythic';if(i>=148)return'Legendary';if(i>=134)return'Epic';if(i>=114)return'Rare';if(i>=76)return'Uncommon';return'Common'}
export const BEES:BeeDef[]=[];
{const r=rng(12345);const used=new Set<string>();
 for(let i=0;i<156;i++){let name='';let guard=0;do{name=pick(r,BEE_A)+' '+pick(r,BEE_B)+(i%3===0?pick(r,BEE_C):'');guard++}while(used.has(name)&&guard<40);used.add(name);
  const rarity=beeRarity(i);
  if(i>=150&&i<156)name=['Queen Marigold','Queen Aurelia','Queen Primrose','Queen Starlight','Queen Moonmoth','Queen Ambrosia'][i-150];
  const pack=i>=150?'Royal Pack':i>=140?'Crystal Pack':i>=118?'Nightfall Pack':i%4===3?'Blossom Pack':BEE_PACKS[i%5];
  BEES.push({id:i,name,rarity,trait:TRAITS[i%TRAITS.length].name,pack,hue:Math.floor(r()*360),base:Math.round(2*RARITY_MULT[rarity]*(1+(i%7)*0.08)),emoji:i>=150?'👑':i>=140?'💎':i>=118?'🌙':'🐝'});} }

export interface CritterDef{id:number;name:string;archetype:string;emoji:string;rarity:Rarity;trait:string;base:number;plan:string}
const ARCH:[string,string,string][]=[
 ['Bunny','🐰','rabbit'],['Alpaca','🦙','alpaca'],['Fox','🦊','fox'],['Capybara','🦫','capy'],['Red Panda','🐼','panda'],['Duckling','🦆','duck'],
 ['Slime','🟢','slime'],['Cloud Sheep','🐑','sheep'],['Mini Dragon','🐉','dragon'],['Kitten','🐱','cat'],['Puppy','🐶','dog'],['Hedgehog','🦔','hedge'],
 ['Froglet','🐸','frog'],['Piglet','🐷','pig'],['Chick','🐥','chick'],['Goat Kid','🐐','goat'],['Fawn','🦌','deer'],['Otter','🦦','otter'],
 ['Koala','🐨','koala'],['Penguin Chick','🐧','penguin'],['Axolotl','🦎','axo'],['Mushroom Sprite','🍄','mush'],['Hamster','🐹','hamster'],['Sea Bunny','🐇','rabbit'],
 ['Calf','🐮','calf'],['Chinchilla','🐭','mouse'],['Platypus Pup','🦆','duck'],['Honey Bear Cub','🐻','bear'],
];
const BREEDS=['Meadow','Clover','Honeyglow'];
function critRarity(i:number):Rarity{if(i>=82)return'Legendary';if(i>=76)return'Epic';if(i>=64)return'Rare';if(i>=42)return'Uncommon';return'Common'}
export const CRITTERS:CritterDef[]=[];
{ARCH.forEach((a,ai)=>{BREEDS.forEach((b,bi)=>{const i=ai*3+bi;const rarity=critRarity(i);CRITTERS.push({id:i,name:`${b} ${a[0]}`,archetype:a[0],emoji:a[1],rarity,trait:TRAITS[(i*3)%TRAITS.length].name,base:Math.round(1.5*RARITY_MULT[rarity]*(1+bi*0.15)),plan:a[2]});});});}

export interface AccDef{id:string;name:string;cat:'Head'|'Neck'|'Held';emoji:string;rarity:Rarity}
const HATS=['Beret','Tiny Crown','Frog Hood','Flower Cap','Top Hat','Cowboy Hat','Sailor Cap','Star Hairclip','Leaf Hood','Bee Bonnet','Wizard Hat','Petal Bow','Acorn Cap','Moon Tiara','Straw Hat','Rainbow Beanie','Honey Dipper Hat','Cat Ears','Bunny Ears','Mushroom Cap'];
const HELD=['Tiny Honey Dipper','Lantern','Teacup','Mini Book','Yarn Ball','Flower Wand','Bubble Wand','Cookie','Tiny Umbrella','Sparkle Jar','Paintbrush','Mini-Nectar Bottle'];
const NECK=['Plaid Scarf','Flower Garland','Bell Collar','Star Necklace','Tiny Bowtie','Honey Charm','Rainbow Scarf','Leaf Capelet'];
const ACC_MATS=['','Rose ','Golden ','Pastel ','Rainbow ','Velvet ','Denim '];
export const ACCESSORIES:AccDef[]=[];
{const r=rng(777);const rar=(i:number):Rarity=>i>110?'Epic':i>88?'Rare':i>55?'Uncommon':'Common';
 HATS.forEach((h,hi)=>{for(let m=0;m<3;m++){const id=ACCESSORIES.length;ACCESSORIES.push({id:`a${id}`,name:ACC_MATS[m]+h,cat:'Head',emoji:['🎩','👒','🌸','👑','🧢','🎀','🍄','⭐'][hi%8],rarity:hi>14&&m===2?'Epic':rar(id)});}});
 HELD.forEach((h,hi)=>{for(let m=0;m<3;m++){const id=ACCESSORIES.length;ACCESSORIES.push({id:`a${id}`,name:ACC_MATS[m]+h,cat:'Held',emoji:['🍯','🏮','🍵','📖','🧶','🪄','☂️','🍪'][hi%8],rarity:rar(id)});}});
 NECK.forEach((h,hi)=>{for(let m=0;m<4;m++){const id=ACCESSORIES.length;ACCESSORIES.push({id:`a${id}`,name:ACC_MATS[m]+h,cat:'Neck',emoji:['🧣','🔔','🎀','⭐'][hi%4],rarity:rar(id)});}});
 // pad exactly deterministically if needed
 let extra=0;while(ACCESSORIES.length<132){const id=ACCESSORIES.length;ACCESSORIES.push({id:`a${id}`,name:`Glitter Charm ${++extra}`,cat:'Neck',emoji:'✨',rarity:'Rare'});}
 ACCESSORIES.length=132;}

export interface StickerDef{id:string;name:string;emoji:string;finish:string;rarity:Rarity}
const STK_EMOJI=['🐝','🌸','🍓','⭐','🌈','🍯','🦋','🐰','🍄','💛','🌙','☀️','🐸','🎀','🍀','💎','🐥','🌻','🫧','🍰'];
const STK_WORDS=['Daydream','Honey Glow','Bee Happy','Stay Cozy','Flower Nap','Sweet Meadow','Tiny Victory','Rainbow Nap','Cloud Club','Berry Care Club','Sleepy Club','Sparkle Squad'];
export const STICKERS:StickerDef[]=[];
{const r=rng(4242);for(let i=0;i<108;i++){STICKERS.push({id:`s${i}`,name:`${STK_EMOJI[i%20]} ${STK_WORDS[i%12]} ${Math.floor(i/12)+1}`,emoji:STK_EMOJI[i%20],finish:i%9===0?'Holographic':i%4===0?'Glossy':'Matte',rarity:i>96?'Epic':i>72?'Rare':i>40?'Uncommon':'Common'});}}

export interface FlowerDef{id:number;name:string;emoji:string;flavor:string;aura:string;cost:number;honeyMult:number;coinMult:number;color:string}
const FLOWER_NAMES:[string,string,string,string,number,number,number][]=[
 ['Clover Patch','🍀','Clover Honey','+25% coin drops nearby',30,1.1,1.25],['Lavender Tuft','🪻','Lavender Honey','Alpacas & sheep +150% wool-coins',80,1.2,1.15],
 ['Sunflower Row','🌻','Sunflower Honey','Bees +40% honey in daylight',120,1.4,1],['Moonbell','🌙','Starlight Honey','Rainbow breeding odds +25%',200,1.3,1.1],
 ['Golden Lotus','🪷','Golden Honey','+50% all yields in aura',400,1.8,1.5],['Sakura Sprig','🌸','Sakura Honey','Blossom breeze coins',150,1.25,1.3],
 ['Dew Daisy','🌼','Dew Honey','Babies grow 30% faster',60,1.15,1.1],['Berry Blossom','🫐','Berry Honey','Critters find dew & berries',90,1.2,1.2],
 ['Night Violet','💜','Twilight Honey','Night bees visit more',180,1.35,1.1],['Rainbow Tulip','🌈','Prism Honey','Shiny luck +10%',350,1.6,1.4],
];
export const FLOWERS:FlowerDef[]=[];
{const names:string[][]=[['Petal Poppy','🌺','Poppy Honey'],['Sugar Rose','🌹','Rose Honey'],['Mint Sprout','🌿','Mint Honey'],['Peach Blossom','🍑','Peach Honey'],['Bluebell Bell','🔔','Bluebell Honey'],['Buttercup','🧈','Buttercup Honey'],['Forget-Me-Not','💙','Memory Honey'],['Honeysuckle','🐝','Honeysuckle Honey'],['Star Jasmine','⭐','Jasmine Honey'],['Cloud Puff','☁️','Cloud Honey'],['Ember Marigold','🧡','Marigold Honey'],['Frost Lily','❄️','Frost Honey'],['Amber Dahlia','🌼','Dahlia Honey'],['Velvet Iris','💜','Iris Honey'],['Dawn Lily','🌅','Dawn Honey'],['Moss Rose','🌿','Moss Honey'],['Candy Cosmos','🍬','Cosmos Honey'],['Sunbeam Daffodil','☀️','Daffodil Honey']];
 FLOWER_NAMES.forEach((f,i)=>FLOWERS.push({id:i,name:f[0],emoji:f[1],flavor:f[2],aura:f[3],cost:f[4],honeyMult:f[5],coinMult:f[6],color:['#7ac74f','#b79ced','#ffb340','#8fb7ff','#ffd700'][i%5]}));
 names.forEach((n,i)=>FLOWERS.push({id:10+i,name:n[0],emoji:n[1],flavor:n[2],aura:'Gentle aura: +10% honey & coins',cost:50+i*22,honeyMult:1.1+(i%5)*0.08,coinMult:1.1,color:['#ff9db1','#ffd166','#9be15d','#7cc7ff','#c3a6ff'][i%5]}));}

export interface DecorDef{id:string;name:string;emoji:string;cost:number;appeal:number}
const DECOR_BASE:[string,string,number][]=[['Cozy Cushion','🛋️',80],['Tiny Tent','⛺',250],['Pinwheel','🎡',120],['Birdbath','🛁',180],['Lantern Post','🏮',300],['Wooden Fence','🪵',90],['Mushroom Stool','🍄',140],['Honey Barrel','🍯',220],['Yarn Ball','🧶',60],['Flower Arch','🌸',400],['Picnic Blanket','🧺',110],['Tiny Fountain','⛲',500],['Log Bench','🪵',130],['Star Lamp','⭐',350],['Cloud Pouf','☁️',200],['Bee Signpost','🪧',70]];
export const DECOR:DecorDef[]=[];
{const mats=['','Painted ','Mini ','Pastel ','Golden '];let i=0;DECOR_BASE.forEach((d,bi)=>{for(let m=0;m<4&&i<64;m++,i++){DECOR.push({id:`d${i}`,name:mats[m]+d[0],emoji:d[1],cost:d[2]*(m+1),appeal:1+m+bi%3});}});}

export const ZONES=[
 {name:'Sunny Meadow',emoji:'☀️',sky:['#bfe8ff','#fff3c4'],grass:'#7ec850',cost:0,cap:12,hives:2},
 {name:'Sakura Courtyard',emoji:'🌸',sky:['#ffd9e8','#fff0f6'],grass:'#8fd07a',cost:1500,hives:3,cap:16},
 {name:'Mushroom Hollow',emoji:'🍄',sky:['#cbb7ff','#ffe9d6'],grass:'#6aa84f',cost:8000,hives:3,cap:20},
 {name:'Autumn Orchard',emoji:'🍂',sky:['#ffd2a1','#fff1d6'],grass:'#b5a642',cost:30000,hives:4,cap:24},
 {name:'Snowy Pineyard',emoji:'❄️',sky:['#cfeaff','#ffffff'],grass:'#eef7ff',cost:120000,hives:4,cap:28},
 {name:'Starlight Conservatory',emoji:'⭐',sky:['#2b2a6b','#7b6fd6'],grass:'#4a7a5a',cost:600000,hives:6,cap:36},
] as const;
export const HIVE_THEMES=['Classic Wood','Mushroom Hive','Cottage Hive','Glass Terrarium','Honey Pot','Star Lantern'] as const;
export const RECIPES=[
 {id:'spiced',name:'Spiced Clover Honey',emoji:'🍯',cost:{honey:20,fluff:5},desc:'Sells instantly for 5× its honey in coins',effect:'coins'},
 {id:'nectar',name:'Growth Nectar',emoji:'🌱',cost:{honey:15,stardust:2},desc:'Instantly ages a selected baby by 30 min',effect:'age'},
 {id:'lovejam',name:'Love Jam',emoji:'🍓',cost:{honey:25,fluff:8},desc:'Triggers breeding between two adults',effect:'love'},
 {id:'drizzle',name:'Prismatic Drizzle',emoji:'🌈',cost:{jelly:3,stardust:5},desc:'10 min: doubles shiny/rainbow luck',effect:'luck'},
 {id:'ambrosia',name:'Mythic Ambrosia',emoji:'✨',cost:{jelly:20,stardust:40},desc:'Endgame marvel: +50% all yields for 1h',effect:'ambrosia'},
] as const;
export const PRESTIGE_TREE=[
 {id:'coins',name:'Golden Meadow Coins',desc:'+50% base coin value',max:10},
 {id:'honey',name:'Deep Honeycombs',desc:'+50% honey production',max:10},
 {id:'pity',name:'Faster Pity',desc:'Pity counters charge 15% faster',max:5},
 {id:'rainbow',name:'Rainbow Blessing',desc:'+Higher rainbow odds',max:10},
 {id:'helpers',name:'Starting Helpers',desc:'Begin each migration with helpers',max:3},
 {id:'idle',name:'Migration Winds',desc:'+Multi-pasture idle efficiency',max:10},
] as const;
export const QUEST_DEFS=[
 {id:'q1',name:'Deliver 3 Jars of Lavender Honey',desc:'Plant Lavender & bank honey',reward:'Accessory Pack'},
 {id:'q2',name:'Hatch a Pastel Bunny',desc:'Own any Pastel-variant Bunny/Sea Bunny',reward:'Bee Pack'},
 {id:'q3',name:'Dress 5 Bees in Hats',desc:'Equip Headgear on 5 bees',reward:'Royal Jelly ×5'},
 {id:'q4',name:'Pet 20 friends',desc:'Click critters & bees to pet',reward:'Sticker Pack'},
 {id:'q5',name:'Plant 5 flower patches',desc:'Your pasture smells amazing',reward:'Critter Crate'},
 {id:'q6',name:'Reach 1,000 total coins',desc:'Happy scampering pays off',reward:'Stardust ×10'},
 {id:'q7',name:'Craft a kitchen good',desc:'Visit the Honey Wagon',reward:'Bee Pack'},
 {id:'q8',name:'Bond heart 3 on a friend',desc:'Pet & feed a favorite',reward:'Royal Jelly ×3'},
] as const;