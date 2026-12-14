# Tiny Apiary — Cozy Desktop Creature Collector & Idle Apiary

A zero-stress, offline-first desktop-strip idle game fusing *Tiny Pasture*'s living
pasture with *Time Is Honey*'s bees, hives and accessory packs. No combat, no death,
no timers that punish — leaving for a week is always safe.

> Note: this lives in `tiny-apiary/` because `creature-collector/` in this workspace
> is a separate, concurrently-developed project (battle creature RPG) — untouched.

## Run

```bash
npm install        # react + vite + typescript only (~73 MB gzip total)
npm run dev        # dev server
npm run build      # production build -> dist/
npm run preview    # preview the production build (verified)
```

Verified: `npm run build` passes (tsc + vite), runtime screenshot-tested headless.

## Desktop strip (A)

The browser build **is** the strip: a fixed-height living pasture at the bottom of
the screen with sky above the grass line (click-through is the native desktop-window
job — see *Desktop wrap* below), plus a slide-up **Sanctuary Drawer** for packs,
dress-up, codex, kitchen, breeding, quests and prestige. **Hide HUD** leaves only
grass, hives, bees and friends on screen.

### Desktop wrap (optional, not bundled)

Wrap `dist/` in Tauri (recommended, ~3 MB) or Electron and set the window to an
always-on-bottom, transparent, click-through-above-the-grass strip, e.g. Tauri:
window decorations off, `alwaysOnBottom`, position anchored bottom, width = screen.
The game itself needs no changes — it is a static web app.

## Architecture

| Path | Role |
|---|---|
| `src/data.ts` | Content tables (deterministic generators): **156 bees** (incl. 6 Queen Bees), **84 critters** (28 archetypes × 3 breeds), **132 accessories** (Head/Neck/Held), **108 stickers**, **28 flowers**, **64 decor**, 6 zones, 5 recipes, 16 traits, 6 prestige nodes, 8 quests |
| `src/engine.ts` | Pure logic: number formatting (K/M/B/T/Qa/Qi/Sx…), variant rolls & parent inheritance, growth stages, yield math, weighted pack rolls, deterministic **offline simulation** (7-day cap), prestige token curve, save export/import (base64) |
| `src/App.tsx` | Canvas renderer (day/night synced to system clock or locked, weather, autonomous critter/bee behaviour), 1 s economy tick, pack opener with pity + Fast Rip ×50, dress-up wardrobe, hive sticker-bombing, kitchen & breeding, helpers/automation, quests, prestige, Pomodoro, WebAudio mixer, autosave (20 s + backup slot + export/import) |
| `src/styles.css` | Cozy warm UI, drawer tabs, pack-reveal modal, Morning Report postcard |

### Core schemas

```ts
OwnedRec  { uid, kind:'bee'|'critter', species, name, variant, trait, bond,
            ageSec, head, held, neck, fav, zone, joyUntil, bornAt }
Variant   = Standard | Pastel(+20%) | Piebald(+35%) | Albino(+50%) | Golden(+100%) | Rainbow(+250%)
Stage     = Baby -> Juvenile -> Adult -> Elder Legend   (ageSec thresholds 60/300/1800)
Hive      { id, name, color, theme, zone, stickers:[{sid,x,y,rot,scale}] }
Patch     { id, flower, x, progress }            // pollination synergy bridge
Save      { coins, honey, jelly, stardust, tokens, fluff, owned[], dexBees[],
            dexCritters[], accOwned[], stickerOwned[], decorOwned[], hives[],
            zonesUnlocked[], pity{}, pantry{}, claimedQ[], eggs[], helpers{},
            prestige{}, weather, timeLock, fps, luckUntil, ambrosiaUntil, stats{} }
```

## Systems map (spec A–Z)

- **B Packs:** Meadow/Blossom/Nightfall/Crystal/Royal bee packs, Critter Crates,
  Accessory & Sticker/Decor packs — coins/honey/jelly only. Per-pack **pity counter**
  (Rare+ guaranteed), Open ×1/×10, **Fast Rip ×50**. Duplicates auto-convert to
  Royal Jelly / Stardust / coins.
- **C Zero-stress:** nobody dies or starves, ever. Petting/feeding only grants Joy
  buffs (2× yield 30 s, growth boost, Happy Frenzy). Offline time is pure bonus.
- **D Dress-up:** every bee & critter has Head + Neck + Held slots, drawn live on
  the canvas sprite. Hives: recolor, 6 themes (Mushroom, Cottage, Glass Terrarium,
  Honey Pot, Star Lantern, Classic), stickers with X/Y/rotate/scale — click a hive
  on the strip to slap stickers on.
- **E Economy:** Coins, Honey, Royal Jelly, Stardust (+ Tokens, Fluff). K/M/B/T/Qa
  formatting. Codex synergy: every unique discovery = permanent global multiplier.
- **F Flowers:** 28 flowers; bees pollinate them (figure-8 waggle flights), blooms
  grant flavour honey (Clover, Lavender, Starlight, Sakura…) and auras — Lavender
  boosts sheep/alpaca wool-coins 2.5×, Moonbells boost Rainbow breeding.
- **G Growth & care:** Baby→Elder stages with size/yield scaling, Bond Hearts 1–10,
  click-to-pet hearts + chime, scatter treats (click grass) → 60 s Happy Frenzy.
- **H Zones:** 6 switchable pastures (Sunny Meadow → Starlight Conservatory);
  off-screen zones keep earning at 25% (+ prestige upgrades).
- **I Offline:** on load, elapsed time (≤7 days banked) is simulated in O(1) math —
  coins, honey, fluff, growth, flower cycles — presented as a **Morning Report**.
- **J Codex:** searchable Stickerbook: 156 bees, 84 critters, 132 accessories,
  108 stickers, 28 flowers, 64 decor, with collection-synergy multiplier.
- **K Kitchen:** Spiced Clover Honey (sell 500🪙), Growth Nectar (+30 min age),
  Love Jam (breeding), Prismatic Drizzle (10 min double shiny luck),
  Mythic Ambrosia (+50% yields 1 h).
- **L Breeding:** two adults (same species or same body-plan) + Love Jam → egg on
  the strip nest (2 min) → baby inheriting parent variants or mutating Rainbow.
- **M Helpers:** Magic Broom, Bumble Collector, Auto-Feeder/Sprinkler (2× flowers),
  Auto-Recycle surplus Commons → Jelly/Stardust.
- **N Behaviour:** scamper, sniff flowers, snooze with Zzz, play-hop, sit; bees
  hover, waggle-dance and land on flowers. Favourites pin as Desk Buddies.
- **O Performance:** Eco FPS toggle 15/30/60, pooled coins/particles, capped
  on-strip actors, 1 s math tick. Autosave 20 s + backup slot + export/import.
- **P Prestige:** Golden Spring Migration at 50K run-coins resets coins/honey/zones
  only — Codex, owned, accessories, stickers, decor, themes migrate. Tokens buy the
  6-node Queen Bee Constellation (+50% values, faster pity, rainbow luck, helpers…).
- **Q Postboard:** 8 untimed cozy orders with pack/jelly/stardust rewards.
- **R Variants:** Standard→Rainbow chase variants with yield multipliers & sparkles.
- **S Audio/Study:** WebAudio-generated rain/buzz/kalimba mixer (no audio files),
  pet chimes, Silence mode; 25/5 Pomodoro that awards a free Accessory Pack.
- **T Traits:** 16 personality/job traits (Pollen Hoarder, Nap Lover, Queen's Guard…)
  shown per friend; mix squads per hive/pasture.
- **U UI:** Hide-HUD one-click zen mode; searchable Sanctuary storage (species,
  variant, trait, dupe, outfit state) with Desk Buddy pins.
- **V/W Sky & weather:** dawn/noon/golden/night from the system clock or locked;
  Sunshower, Blossom Breeze, Firefly Evening, Rainbow After Rain — each with real
  economy/visual effects, plus fireflies & stars at night.
- **X/Y/Z Endgame:** Bond mastery stars/emotes, 64 placeable decor with Cozy Appeal
  %, Rainbow/Golden Living Dex, multi-migration Constellation maxing, Mythic
  Ambrosia and Celestial-tier Crystal/Royal bee pools across all 6 pastures.

## Balance note

Early game: ~1–3 coins/s and honey/s so the first pack lands in about a minute;
compounding comes from Codex synergy, variant/rarity/elder multipliers, flower
auras, decor appeal, helpers and the prestige tree. Packs stay cheap in coins/honey
by design — the chase is variants, queens and the Living Dex, per the zero-stress brief.