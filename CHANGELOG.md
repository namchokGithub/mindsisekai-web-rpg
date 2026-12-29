# Changelog

All notable changes to MindsIsekai are recorded here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).
`0.x` means prototype: content, balance and save format may still change. Build metadata (`+YYYYMMDD`) is the build date and does not affect version order.

## [Unreleased]

### Added

- **UI v2 layout** ([spec](docs/superpowers/specs/2026-12-09-ui-v2-design.md)):
  - Grouped sidebar (Gathering, Production, Combat, Character, World, Records) with each skill's level, EXP bar and a dot on the running skill.
  - A **Stage** at the top of every main page: location background, player and target, and a live overlay with the current task or fight.
  - Right dock with Bag / Equipment / Queue tabs on screens 1280px and wider; narrower screens open the same tabs in a drawer.
  - Skill pages with a thin header (level, speed, tool, next mastery) and action cards with Start / Repeat / + Queue, all visible without scrolling on a 1440×900 screen. A recipe says so when its missing materials are in Home Storage.
  - The current activity shows once per page: on the Stage with Repeat / Pause / Stop on its own page and the Dashboard, in the Now bar everywhere else.
  - Farming has its own page.
  - Combat page: enemy and dungeon cards. A fight plays on the Stage: HP in the corners, an action gauge under each fighter, and Pause / Retreat right below. Skills show as status (in use, cooldown) because Auto Combat picks them.
  - Results play on the Stage: damage, healing and loot float over the actors, attackers lunge, targets flinch, and a beaten enemy falls. Loot shown there no longer repeats as a toast. With reduced motion the numbers appear without movement.
  - A Dashboard (replaces Overview): up to three next steps with their action (e.g. claim a quest on the spot), build stats, resources, quests, and the queue when it is not empty.
  - World areas shown as cards with the area background.
- 32×32 card art for the resource nodes, recipes and farm plots, shown on the action cards and on the Stage while you work.
- Custom art: drop PNGs into `src/assets/art/<backgrounds|actors|cards|icons>/<id>.png` (see the README there). Missing files fall back to the built-in icons; large images are smoothed instead of pixelated.
- Talents page: four branches with links between talents, each showing what it gives (e.g. `ATK +3`) and the stat before and after you learn it. Classes show their outfit and what switching gains or loses. The skill level list is gone from this page; levels are in the sidebar (on phones, under More).
- The Dashboard warns about low HP with a shortcut to use food or a potion, or to cook.
- Bag shows icons and amounts; pick an item to see its details and actions. Equipment shows the stat before and after you equip it. Discard sits apart from Store and still asks for confirmation.
- **Quick Bag** drawer from the HUD backpack button or the `B` key, on every tab (equip, use, deposit, enhance, discard). `Esc` or a click outside closes it.

### Changed

- Redrew all 33 pixel icons with shading, highlights and coloured outlines instead of black ones. Enemy icons now match their fight art.
- The Event Log button moved from the page corner into the top bar, so it no longer covers cards or menu items.
- The dungeon moved from the World tab to the Combat page. The Skills tab is now **Talents**, and Home no longer shows the farm plots.
- **Repeat gathering waits for the node to respawn** instead of stopping when it runs out, so leaving the game (or offline progress) keeps gathering. The Now bar shows "Waiting" with the respawn timer. A repeat gather now keeps going until you press Stop and does not hand over to the queue; it still stops when the bag is full. Spec P2 D6 amended (playtest `23cf7873`: 48 depletion stops, 4 h idle with no gains).
- Starter Ore Vein has 3 charges (was 2), the same as the oak tree and the pond.
- Activity progress bars and timers (activity, respawn, combat actions, Guard, skill cooldowns) now move smoothly between the 1s ticks, with tenths of a second under 10s (e.g. `2.3s / 5.0s`). This only changes the display: ticks, commits, saves and the event log stay the same.

### Fixed

- The Event Log button badge counts only entries you have not seen yet and clears after you open the log.

## [0.1.0-beta.2+20261209] — 2026-12-09

Playtest fixes from save `r1228` and event log `23cf7873`, plus inventory/home quality-of-life. Save schema stays **v7**: beta.1 saves load as-is.

### Added

- **Bag upgrades** (Home tab): 8 → 12 → 16 → 20 slots for gold plus bag materials (40g + 5 Oak Wood; 120g + 3 Iron Ingot + 3 Slime Gel; 300g + 6 Iron Ingot + 5 Slime Gel). Bag size is kept through Rebirth (contents are still emptied). Bag size is read from the save's slot count, so no schema bump.
- Skills tab button shows a badge with unspent skill points; the character level-up toast says "+1 skill point"; the Skill points row now sits at the top of the Skill Tree card.
- Rebirth shows a "Rebirth complete" toast and a summary banner (new life, origin, legacy bonus, kept bag size, reset gold).
- Drag and drop items between the Bag and Home Storage, with split presets (1 / 3 / 5 / 10 / Max).
- Sort the Bag and Home Storage by name, amount or type.
- Merchant: sell a custom quantity or the whole stack.
- Enhancement asks for confirmation in a dialog that shows the material cost and the bonus per level.

### Changed

- **Home Storage has no slot limit** (was 8 slots).
- **Beta: Auto Combat is always on** when starting or resuming a fight or dungeon, with no low-HP or pending-loot stop. The low-HP pause below stays in the core but does not trigger while this beta setting is forced.
- The simulation keeps running when you switch browser tabs; it only pauses on page close/navigation.
- Event Log is a floating menu (paper icon) instead of an inline panel; it hides "Queued …" combat-action notes (resolved hits are still logged).
- Warnings show as a snackbar with readable messages instead of an inline banner.
- Combat card compares Guard timing with a telegraphed hit ("Guard is up and will block it", "Guard ends 1.0s before the hit", "on cooldown — won't be ready in time") and explains a low-HP auto pause.
- Idle Now bar shows respawn timers for depleted resource nodes and offers "Gather at …" for nodes that still have charges.
- Skills tab shows each class's stat changes versus the current build before switching.
- Durations show whole seconds, with decimals only under one second. Checkboxes, scrollbars, file inputs and other form controls match the game theme.

### Fixed

- Rebirth eligibility now needs character Lv 5 **or a boss clear in the current life**. Before, a boss clear from any earlier life kept every new Lv 1 life eligible, so legacy could be farmed in seconds.
- Past-life history `bossCleared` now reflects that life only (stored as optional `rebirth.bossClearedThisLife`; missing in older v7 saves means `false`, no schema bump).
- The legacy **Wanderer** origin is no longer offered or accepted on Rebirth. Lives already on Wanderer default to the first selectable origin at their next Rebirth.
- Auto Combat now Guards against a telegraphed boss skill when Guard can land in time (before, it kept attacking into `quake_slam`).
- When Auto Combat stops for low HP, the fight is paused instead of continuing without player input.
- A queued gather that was blocked by a depleted node starts again by itself once the node respawns.
- Waking a laptop from sleep no longer credits the whole gap (up to 8h) as foreground play. A foreground tick now catches up at most 2 minutes (`RULES.foregroundCatchUpMaxMs`, enough for hidden-tab timer throttling). Longer gaps go through offline reconciliation and its summary when Offline is on; otherwise running work is paused and the gap earns nothing.
- Planting a seed or queueing an activity while something is running no longer drops up to 1s of that activity's progress.

### Developer

- Testing policy in `AGENTS.md`: automated tests cover core rules and complex/safety-critical flows only; low-value change-detector and UI-wiring tests removed.

## [0.1.0-beta.1+20261209] — 2026-12-09

First playtest beta. Single-player, browser-only, text/UI-driven fantasy life & idle RPG prototype. Save schema **v7**.

### Added — Game core

- **Character:** creation with Origin (Human / Dwarf / Beastkin) and Class (Warrior / Artisan / Gatherer, unlocks at character Lv 2). Separate character EXP and 9 skill tracks (Mining, Woodcutting, Fishing, Farming, Smithing, Crafting, Cooking, Alchemy, Combat). Shared skill tree with respec preview; skill mastery Lv 2 milestones.
- **Gathering:** Mining, Woodcutting and Fishing (weighted catch) on finite resource nodes that respawn.
- **Production:** Smithing, Crafting, Cooking and Alchemy through one shared recipe engine; recipes only use items in the bag.
- **Equipment:** Weapon, Pickaxe and Axe slots; rarity and affixes; guaranteed enhancement `+1` to `+3`. Out-of-combat consumables.
- **Combat:** timed 1v1 combat with Attack / Slash / Guard, online Auto Combat with HP-based stop, bounded pending loot that must be claimed.
- **Dungeon:** 2-stage `ruins_dungeon` with a continue gate between stages; `ancient_guardian` boss with phase 2 and a telegraphed `quake_slam`.
- **Idle play:** Repeat mode, a 5-entry FIFO activity queue, and opt-in offline progress (capped at 8 h, negative clock jumps rejected, summary shown on return).
- **Home:** 2 farm plots growing on world time with Day/Night phases, 8-slot home storage (never feeds recipes), Forge Lv 2 upgrade.
- **World & economy:** 4 areas (`starting_home`, `whispering_forest`, `iron_cavern`, `ancient_ruins`), single-currency gold merchant (atomic buy/sell from the bag), 3 NPC quests.
- **Records:** Bestiary, Collection (real acquisitions only), Achievements.
- **Rebirth:** voluntary rebirth with a pure preview and stale-preview guard; bounded legacy bonus `B(R) = 0.50 * R / (R + 4)` on gathering speed only; lifetime achievement claim ledger.

### Added — Saves & data safety

- IndexedDB persistence with a single exclusive writer (Web Locks), save identity/revision compare-and-set, and a previous-valid backup for recovery. Mutations halt on storage failure.
- Full migration chain `v1 → v7` with stored fixtures. Migrated running activities load paused.
- Save JSON export/import with validation and backup rotation.
- Bounded action identity (last 256 action IDs) against duplicate rewards; content-reference validation with a content-migration registry.
- Committed event log with `seq / revision / lifeId / source`, written in the same transaction as the snapshot (last 20,000 events per save). Settings → **Export Playtest Log** (JSONL).

### Added — UI

- Sidebar navigation on desktop; bottom navigation with **More** on mobile (< 768 px).
- Sticky HUD (name, level + EXP bar, HP bar, gold, life, offline status) and **Now bar** with the current activity, progress, Repeat/Once, Pause/Resume and Stop.
- 31 hand-drawn 16×16 pixel icons (items, enemies, resource nodes, navigation, UI) rendered as crisp SVG at ×1–×4; VT323 pixel font (OFL, self-hosted) for headings.
- Design tokens and palette derived from the Slimekai mascot; favicon and theme colour.
- Feedback: toasts for item gains, level-ups, achievements, victory/defeat and quest gold; level-up glow; boss telegraph pulse. All motion respects `prefers-reduced-motion`.
- Player-readable text instead of internal IDs and reason codes across all tabs (e.g. "Not enough materials", "Life 2").
- Restyled tabs: Overview, Skills, Home, World, Merchant, Journal (silhouettes for unknown entries), Rebirth (irreversible-action warning), Settings.
- Restyled native `<select>` (pixel chevron, hover/active/disabled states) — still a real `<select>` for keyboard, screen-reader and mobile-picker support.

### Testing

- 213 automated tests (Vitest): core, adapters, coordinator, UI, migration fixtures, headless balance harness, P0–P4 acceptance and hardening regression H01–H10.

### Known limitations

- Text/UI-driven only: no sprites, maps, spatial combat or tile housing (V1 non-goals).
- Two-tab writer-lock behaviour not yet re-verified in a real browser for this build.
- The open list of a `<select>` is drawn by the OS and cannot be themed.
- Some core-generated system notes are still technical (e.g. "Queued Slash (1800 ms)").
- Final accessibility / responsive pass (U7) not done yet.
