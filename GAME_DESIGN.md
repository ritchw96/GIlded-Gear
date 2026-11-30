# Steampunk Fantasy Pawn Shop — Game Design

Working title. Living document: update as decisions change.

## Platform & Tech
- **Targets:** PC (Windows/Mac via Electron or Tauri, Steam later) and Mobile (Android/iOS via Capacitor).
- **Engine:** TypeScript + Phaser 3 for the 2D game; Three.js for the 3D inspection minigame.
- **Controls:** every feature must work with mouse/keyboard *and* touch.
- **Screen:** landscape, 1280×720 base resolution scaled to fit. Phones held upright get a "turn your phone" prompt.
- **Look: HD-2D** (in the spirit of Octopath Traveler, all original assets). The game world is a Three.js 3D diorama (`src/world/`) with pixel-art characters and items as lit, shadow-casting billboard sprites, plus bloom, tilt-shift depth of field, vignette and filmic tone mapping. The Phaser UI sits on a transparent canvas on top.
  - The player's shopkeeper is visible behind the counter; customers walk in through the door. Characters are built from layered parts (species, skin, hair, outfit, hat, extras) in `src/world/sprites.ts`, the same data a future **character creator** will edit (`GameState.player.look`).
  - Close-ups (the "On the Counter" appraisal card) and UI panels use painted art.
- **UI art:** painted in code with the Canvas 2D API (gradients, rim lighting, glows, wood grain, parchment), baked into textures at 2x and rendered on a 1.5x-resolution canvas. No external artist assets. Mood: warm lamplight, mahogany and brass, a sunset city through the shop window, glowing aether accents.
  - Fonts: Cinzel / Cinzel Decorative (headings), EB Garamond (body and numbers), bundled via @fontsource.
  - Customers: humans, elves, dwarves, goblins and clockwork automatons; frock coats, aviator jackets, mage robes, tinker's aprons; hats, goggles, monocles.
  - Shoddy forgeries use a duller, greener alloy that sharp-eyed players can learn to spot.
  - Dev previews: `#gallery` (item close-ups) and `#people` (walks each species through the shop) in the URL while running `npm run dev`.

## Core Loop
1. Customers bring items to the counter.
2. **Inspect** the item (3D minigame) to judge authenticity and condition.
3. **Appraise** its value and **haggle** a buy price.
4. Display and **sell** stock to shoppers for profit.
5. Spend profit on **shop upgrades**, **gear**, and **crafting**.
6. Go out to get rarer stock: **Expedition Mode**, **Raid Mode**, and sell the best pieces at **Market Events**.

## Modes

### 1. Shop (core)
- Customers have personalities: honest, desperate, con artist, collector. Their behaviour hints at the deal.
- Haggling: offer/counter-offer; customer patience and mood.
- Selling: set prices on display items; shoppers browse and buy or haggle.
- Reputation: buying fakes or ripping people off has consequences.

### 2. 3D Inspection Minigame
- Item shown in 3D; rotate by drag (mouse or finger), zoom with scroll or pinch.
- Fakes have **tells** that are only visible from certain angles or with certain tools:
  - **Loupe:** maker's marks, hallmarks, engraving quality.
  - **Aether lamp (UV-style):** hidden runes or repairs glow.
  - **Scale:** weight vs. expected material.
  - **Tuning fork / tap:** sound reveals hollow or wrong metal.
  - **Gear gauge:** mechanical items, wrong gear count or tooth pattern.
- Tools are unlocked and upgraded through shop upgrades.
- Result feeds appraisal: authenticity confidence, condition, rarity.

### 3. Shop & Business Upgrades
- Bigger shop, more display cases, better lighting (sell prices), security (theft), staff (auto-sell, apprentice appraiser), inspection tools, storage, workshop (crafting).

### 4. Expedition Mode
- Send your character into dungeons to loot stock for the shop.
- Upgradeable gear (weapons, armour, tools such as lockpicks and lanterns).
- Risk/reward: deeper means rarer loot but more danger. Losing a run costs some loot.
- Format still to decide (e.g. room-by-room exploration).

### 5. Raid Mode (horde survivor)
- Move the character (virtual joystick on mobile, WASD/stick on PC); **weapons fire automatically**.
- Waves of monsters swarm in; kill them for XP shards and **material drops**.
- In-run level-ups: choose new weapons/upgrades (steam cannon, tesla coil, gear shuriken, alchemical flasks…).
- Runs end with **high-HP bosses** that drop rare materials.
- **Persistent gear:** materials and gold upgrade your weapons and gear between runs.
- Materials are **crafted into rare stock** for the shop.

### 6. Market Events
- Scheduled events (e.g. the Grand Aether Fair) you can attend.
- Auction your rarest items: rival bidders, bidding wars, prices well above the shop's.
- Limited slots, so choose what to bring.

## Build Order
1. ✅ Shop loop prototype (v0.1): customers, simple inspection, haggling, buying and selling, day summary, autosave.
2. ✅ 3D inspection minigame (v0.3): turn the 3D item over; loupe reads the hallmark plate (fakes are misspelled or blurred), aether lamp reveals guild sigils or glowing casting seams, brass scale weighs it. Plus HD-2D item icons and a character creator (new games start there; "Your Shopkeeper" on the title screen edits).
3. ✅ Shop upgrades and economy (v0.5): Shop Improvements from the day summary (display cases, chandeliers, sign, window display, tea service, apprentice appraiser) in `src/game/upgrades.ts`; nightly upkeep; dearer Workshop crafting.
4. ✅ Raid Mode (v0.4): reached from the day summary ("Raid Tonight"). HD-2D foundry arena; 3-minute horde of coglings, gremlins, aether wisps and rust golems, then The Brass Behemoth (slam attacks, summons). Weapons: Steam Pistol, Tesla Coil, Gear Saws, Alchemist Flask, Aether Aura; passives: Brass Ribcage, Steam Boots, Lodestone Charm, Whetted Edge, Overclocked Springs. Drops: Brass Cogs, Gremlin Fangs, Aether Shards, Rust Cores, Behemoth Heart, saved to `GameState.materials` (half kept on defeat or retreat).
   - ✅ The Workshop (from the day summary): **Craft Stock** turns materials + gold into guaranteed-genuine Uncommon/Rare/Legendary pieces made by "The Gilded Gear"; **Raid Gear** buys permanent upgrades (Riveted Greatcoat +health, Pressurised Boots +speed, Lodestone Lining +pickup range, Honed Mechanisms +damage, Second Holster = start with a second weapon). Recipes and gear live in `src/game/workshop.ts`.
5. ✅ Expedition Mode (v0.5): "Delve the Undercroft" from the day summary. HD-2D dungeon rooms across four depths; pick between two passages (the lantern reveals what lies ahead); turn-based fights (Strike, Heavy Blow, Brace, Tonic, Flee) against telegraphed attacks; lockpicking dial for chests and traps; shrines, salvage, relic plinths, stairs, and The Vault Warden boss. Kit upgrades live in the Workshop. Logic in `src/game/expedition.ts`, scene in `src/expedition/`.
6. ✅ Market Events (v0.5): The Grand Aether Fair every 5th evening (from the day summary). Pick up to 3 lots, set a reserve, then six rival collectors bid live in an HD-2D auction hall. Talk the lot up once to raise their limits (a forgery may be exposed: confiscated, −12 rep), or take the current bid. The house keeps 10%. Logic in `src/game/market.ts`, scene in `src/market/` and `AuctionScene`.
7. ✅ Packaging (v0.5):
   - **Web / installable app:** `npm run build` → `dist/`. Includes a manifest, icons (`npm run icons` regenerates them) and an offline service worker, so it can be installed from the browser on PC, Android and iOS.
   - **Desktop (Electron):** `npm run desktop` runs it; `npm run desktop:dist` builds an installer into `release/` (Windows NSIS; macOS DMG and Linux AppImage when built on those systems).
   - **Android (Capacitor):** `npm run android` builds, syncs and opens Android Studio (needs Android Studio + JDK to produce an APK/AAB). Locked to landscape.
   - **iOS (Capacitor):** on a Mac with Xcode, run `npx cap add ios` once, then `npm run ios`.
8. ✅ Story, tuning and polish (v0.6):
   - **Story hook** (`src/game/story.ts`, `LetterScene`): you inherit the shop from Great-Aunt Hesper along with her debt to the Cogwright Lending House. Mr. Silas Vane collects instalments on the evenings of days 7, 14, 21, 28 and 35 (300 / 1200 / 2400 / 4000 / 6000g). A missed instalment rolls into the next with 25% interest and costs reputation; a second miss (or missing the last) means foreclosure and a game-over letter. Paying in full wins the deed and the game carries on debt-free. Vane visits the shop the morning after each instalment; the HUD and the day summary show what is due.
   - **Nights out cost you**: after a delve or a raid the shop opens late (3 fewer customers next day).
   - **Tutorial** (`CoachScene`): the first day is guided by notes from Hesper's shop manual with arrows at the right controls. Three scripted customers: an honest seller (inspect, haggle), a con artist with a forgery (spot it, turn them away), and a buyer (quote, take a counter). Skippable at any point.
   - **New inspection tools** (shop upgrades): the Aether Tuning Fork (strike the piece; plated base metal thunks instead of ringing) and the Gear Gauge (counts escapement teeth on watches, songbirds and compasses against the maker's pattern). Some rare forgeries are now *master forgeries* that pass every basic test and only these tools catch.
   - **Audio** (`src/audio/`): everything synthesised with Web Audio, no files. Sound effects for the shop, inspection, combat, lockpicking, auctions and crafting; a generative score per mode (music-box waltz in the shop, dark drones in the Undercroft, a driving beat for raids, an oom-pah for the Fair). M mutes; there's a Sound toggle on the title and summary screens.
   - **Balance** (`npm run sim -- <days> <runs>`): a headless simulation plays the economy with several player strategies and prints gold over time, debt-clearing and foreclosure rates. Current targets: a sharp player who delves clears the debt ~80% of the time, a casual one ~30%, and shop-only play almost never, so the night modes matter. Shop upgrades are cheaper and upkeep per improvement dropped to 3g, so upgrades pay for themselves; relics are a little less valuable.
   - **Shipping**: `.github/workflows/pages.yml` publishes the web build to GitHub Pages on every push (one-time setup: Settings → Pages → Source: GitHub Actions). `.github/workflows/android.yml` builds a debug APK on demand (Actions tab → Build Android APK → Run workflow) or attaches it to a GitHub release when you push a `v*` tag. Building locally needs JDK 21 and the Android SDK.

9. ✅ Second act, settings and shipping (v0.7):
   - **The Guild Charter** (`src/game/charter.ts`, `CharterScene`): after the debt is paid, the Brasswrights' Guild offers a charter for seven Guild Seals: 80 reputation, a 1,000g single sale, 15 forgeries turned away, the Vault Warden, the Brass Behemoth, 12 levels of shop improvements, and 8,000g in the strongbox. Seals are awarded at closing time with a 200g stipend each; all seven bring the Guildmaster letter. Progress is shown from the evening ledger.
   - **Settings** (`SettingsScene`, from the title and closing-time screens): music and effects volume, mute, screen shake, fullscreen, replay the tutorial, erase the save. Audio prefs live in `src/audio/engine.ts`, device prefs in `src/game/settings.ts`.
   - **Faster loading**: Phaser and Three.js are separate long-cached chunks; Raid, Expedition and the Fair are loaded on demand (`src/modes/`) and prefetched when the game is idle; fonts ship Latin subsets only. First-load game code is ~136 KB, and the build shrank from 3.4 MB to 2.5 MB.
   - **Playtest fixes**: an automated nine-day play-through of the real scenes found the first instalment too steep for players who spend on stock (now 300g); audio levels were measured and evened out (quieter gavel, fork and door bell; raid music down, Undercroft music up).
   - **Release builds**: the Android workflow also produces a release-signed APK and an AAB when signing secrets are configured. See `RELEASING.md`.

10. ✅ Shop levels, raid balance and model fixes (v0.8):
   - **Shop level** (`src/game/progression.ts`): experience from purchases (3), sales (a tenth of the price), forgeries turned away (10), lots sold at the Fair, delves and raids. Ten levels; the HUD and the evening ledger show progress, and closing time announces each new level and what it unlocks. **Delve the Undercroft opens at level 2, the Grand Aether Fair at 3, Raid the Foundry at 4**; the Window Display and Tea Service at 2, the Apprentice at 4, the Tuning Fork at 5 and the Gear Gauge at 6; from level 7 buyers pay 1% more per level. In the sim a good player reaches level 2 on day 2-3, level 4 around day 5-8 and level 10 around day 30. Old saves start at level 4 so no mode is taken away.
   - **Raid Mode eased**: spawns start at 0.7/s and reach ~4.3/s by the boss (was 1.1 rising to 9.2), at most 140 monsters at once (was 230), monsters toughen to x1.8 instead of x2.4, the Steam Pistol fires faster and harder, early levels come quicker, 120 starting health, longer invulnerability after a hit, and a slightly softer Brass Behemoth. A simple bot that only dodges now survives to the boss.
   - **Item models**: hallmarks and sigils sit properly on every piece (curved bands on the songbird plinth and lantern base, the watch caseback, below the goggles' strap, a plaque on the flask's glass, the dagger's ricasso), text is always upright, and the loupe/lamp focus now centres on the spot instead of just turning towards it.
   - **Android CI**: dropped the failing setup-android step (the runners ship with the SDK) and moved to the current action versions.

11. ✅ Shop life, the City Watch and polish (v0.9):
   - **New stock**: clockwork music boxes, brass telescopes and pocket steam pistols (painted art, pixel icons and 3D models), plus a Workshop recipe for a music box. The Gear Gauge also reads music boxes and pistols.
   - **The City Watch** (`src/game/watch.ts`): *Call the Watch* sits beside *Send Away* for every seller. Forgers, fences of stolen goods and wanted thieves pay a reward and raise your **Watch standing** (0-100); accusing an honest customer costs reputation and standing. At 25 the ledger flags items on Watch notices as stolen.
   - **Shop events**: lingerers who may be pickpockets (keep an eye on them, call the Watch, or let them browse and maybe lose stock; the new Brass Watchdog improvement growls at thieves), stolen goods that a constable may trace and confiscate the next morning (selling them on is traced too), and **commissions** from regulars who pay ~170-190% for a particular piece by a deadline.
   - **The Wanted board** (Notice Board scene, from closing time): opens at Watch standing 50 and shop level 6. Three master thieves with portraits, plain-language descriptions and bounties; they walk in disguised as sellers, and calling the Watch on one claims the bounty. A richer wave follows once all three are caught.
   - **Danger tiers** for raids and delves, picked at closing time: Ordinary, Perilous (shop level 6) and Deadly (level 8), with tougher foes and richer hauls.
   - **Moving saves**: Settings → Export gives a save code (copy or download); Import takes a code or file on another device.
   - **Phones**: bigger tap targets for every button on touch screens, tap the price to type an exact amount, fullscreen on Android, and "a/an" fixes in dialogue.
   - **Store prep**: `docs/store/listing.md`, screenshots and a feature graphic (`npm run screenshots`), and a privacy policy page (`public/privacy.html`).

12. ✅ Tips, tests, text and city events (v0.10):
   - **First-time tips** (`src/ui/hints.ts`): a note from Hesper's shop manual the first time each newer system turns up (calling the Watch, lingerers, commissions, stolen-goods notices, constables, city events, danger tiers, the Fair, the Workshop, the Notice Board and the Wanted board). Each shows once per save; "Turn off tips" on any note, or the Settings toggle, silences them. Replay the tutorial in Settings to see them all again.
   - **Larger text** (Settings): grows the ledger, dialogue, tutorial notes and the top bar. On by default on touch screens.
   - **City events** (`src/game/events.ts`): from day 4, now and then something runs for 2-3 days, announced in the morning by Pip the Newsboy and shown in the top bar and on the Notice Board: a craze for one kind of item (+35%), the Collectors' Convention (Rare and Legendary +40%), the Festival of Gears (+3 customers a day), a forgers' ring (more fakes, double Watch rewards), a market slump (sellers -20%, buyers -15%) or a pea-souper fog (2 fewer customers, more pickpockets).
   - **Rules tests** (`tests/game.test.ts`, `npm test`): 28 tests for saving and loading (including old saves and save codes), the debt, nights out, shop levels and unlocks, forgeries and the inspection tools, the City Watch and the Wanted board, city events, haggling and the Guild Charter. They run on every push before the site is published.

13. ✅ Third act, trophies, accessibility and controllers (v0.11):
   - **Guild ranks** (`src/game/legacy.ts`, the Guild Ranks page of `CharterScene`): after the Charter, three ranks judged on the shop's whole history: Master Dealer (30,000g in sales, 3 commissions), Warden of the Market (45,000g, 3 wanted thieves, 16 improvement levels) and Grand Master Pawnbroker (60,000g, a Perilous or Deadly win, 100 reputation). One can be awarded each evening, with a stipend. The last brings the ending letter and a summary of the shop's history (`EndingScene`); play can carry on. In the sim the sales goals fall around days 32, 44 and 57.
   - **New Game+** (from the Charter screen once the debt is cleared, or the ending): the debt is 25% heavier each time; you keep your shopkeeper, shop level, Guild seals and Charter, tips and trophies, and lose the rest. In the sim a sharp player clears NG+1 about 75% of the time and NG+2 about 40%.
   - **Trophies** (`src/game/feats.ts`, `FeatsScene`): 28 achievements in bronze, silver and gold, kept in the save and on the device, so a foreclosure doesn't lose them. The best seven stand on the shop's window sill.
   - **Colour-blind colours** (Settings): greens and reds become blues and ambers, with a safer set of rarity colours. Rarities now always carry a mark as well (● Common, ▲ Uncommon, ◆ Rare, ★ Legendary).
   - **Keyboard and controllers** (`FocusScene`, `src/ui/pad.ts`): arrows, d-pad or stick move a brass frame over anything that can be tapped; Enter/A presses, Escape/B goes back. In inspection, WASD or the right stick turns the piece, Q/E or the triggers zoom, and F/X looks for the hallmark or sigil on the side facing you. I/Y looks through the stock. Raids use the left stick, with Start to pause.
   - **Windows builds** (`.github/workflows/desktop.yml`): an installer and a portable .exe. See `RELEASING.md`.

## Open Questions
- Monetisation (premium vs. free).
- After Grand Master: a rival shop, or seasonal events.
- Store listings (icons, screenshots, descriptions) and a privacy policy for the Play Store.
