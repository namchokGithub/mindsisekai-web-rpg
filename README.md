# mindsisekai-web-rpg

An engine-first, single-player fantasy RPG featuring character progression, life skills, combat, idle progression, and reincarnation.

## Current Milestone: P4 — V1 Playable + Pre-Playtest Core Hardening (Save v7)

- **Architecture:** `React UI` (Tabbed: `Overview / Skills / Home / World / Merchant / Journal / Rebirth / Settings`) -> `Application Coordinator` -> `Headless Game Core` (pure TypeScript) <-> `Platform Adapters` (Clock, Lifecycle, IndexedDB Storage with CAS + Backup Recovery + `v1 -> … -> v7` Migration, Web Locks Exclusive Writer, JSON Import/Export, local committed-event log).
- **Implemented Systems:**
  - **P0–P1 Core Loop:** Gathering (`Mining`, `Woodcutting`, `Fishing`), Production (`Smithing`, `Crafting`, `Cooking`, `Alchemy`), Equipment (`Weapon`, `Pickaxe`, `Axe`), Timed 1v1 Combat, Persisted `mulberry32` RNG, Bounded Pending Loot.
  - **P2 Shared Progression:** Multi-boundary `advanceSimulation`, Repeat (AFK), Online Auto Combat, FIFO Activity Queue, Opt-in Offline Reconciliation (`8h` cap, clock anomaly protection).
  - **P3a Character & Life:** Origins & Classes, Shared Skill Tree + Respec, Skill Mastery Lv2, Autonomous World Time Farming + Day/Night cycle, Home Storage (`8` slots) + Forge Lv2, Out-of-Combat Consumables, Equipment Rarity/Affix & Guaranteed Enhancement (`+1..+3`).
  - **P3b World, Economy & Records:** World Areas, Single-Currency Gold Merchant, 2-Stage `Ruins Sanctum` Dungeon + `Ancient Guardian` Boss Phase 2 Telegraph, NPC Quests, Bestiary, Collection, and Achievements.
  - **P4 V1 Playable:** Voluntary Rebirth (`Eligibility -> Preview -> Confirm -> New Life`), Bounded Gathering Speed Legacy (`B(R) = 0.50 * R / (R + 4)`), Lifetime Achievement Ledger, Validated Save JSON Import/Export with Backup Rotation, Stored `v1–v5` Migration Fixtures, and Headless Balance Harness.
  - **Pre-Playtest Core Hardening (Save v7):** Bounded action identity (session IDs + `cycleIndex`, last `256` IDs kept), save `contentVersion` with content-reference validation and a content-migration registry (`src/core/content-refs.ts`), and committed-event identity (`seq / revision / lifeId / source`) persisted to a bounded local event log (last `20,000` per save).

## Playtest Log

Each committed game event is stored on this device only (IndexedDB store `events`, last `20,000` per save). To share a playtest session: open **Settings → Export Playtest Log**. It downloads `mindsisekai-events-<saveId>.jsonl` (one JSON event per line, ordered by `seq`).

When content IDs change (rename/remove an item, node, recipe, …), bump `RULES.contentVersion` in `src/core/content.ts` and add a step to `CONTENT_MIGRATIONS` in `src/core/content-refs.ts`; otherwise saves that reference the old IDs are rejected on load (the backup is tried, the primary is not overwritten).

## Local Development

```bash
pnpm install
pnpm dev
```

## Verification

```bash
pnpm typecheck   # TypeScript strict check
pnpm test:run    # Core, adapter, coordinator, UI, P0–P4 and hardening H01-H10 regression suites
pnpm build       # Production Vite build
```
