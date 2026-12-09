# MindsIsekai P4 — V1 Playable Decision Boundaries (Task 0 Gate)

> **Status:** Approved — Confirmed by user for P4 implementation (`schemaVersion: 5 -> 6`).
> **Spec Reference:** GDD Rev.04 pp. 4, 13, 15, 19–22; Plan: `docs/superpowers/plans/2026-12-08-p4-v1-playable.md`.

## Confirmed / Proposed Decisions (`D1–D9`)

| # | Decision | Proposed V1 Rule |
| --- | --- | --- |
| **D1** | **Rebirth Eligibility** | Voluntary only (never triggered by combat defeat). Eligible when **Character Level `>= 5`** OR the **Ancient Guardian was defeated in the current life** (`rebirth.bossClearedThisLife`; the lifetime `first_boss_clear` achievement no longer counts — amended 2026-12-09 after playtest r1228 showed instant Lv 1 rebirth loops). Only selectable origins (`human`/`dwarf`/`beastkin`) may be chosen; legacy `wanderer` is rejected. Requires no active/paused encounter or dungeon; any running/paused activity or queue is stopped on confirm. |
| **D2** | **Retention Matrix** | **Reset (Per-Life):** Character Level/EXP/HP (Lv 1, full HP for chosen Origin), Class (`unclassified`), all 9 Skill tracks (Lv 1, 0 EXP), Skill Tree (`['root']`), Inventory (Bag), Equipment, Wallet Gold (`20g`), Resource Nodes (full charges), Activity/Queue/Encounter/Dungeon/Cooldowns/PendingLoot, `completedActionIds`.<br>**Retain (Lifetime):** `saveId`, `revision` (monotonic forward), `simulationCursor.wallMs` (never rewinds), `rng` stream (continues), `nextInstanceSeq` (continues), `offlineConsent`, `rebirth.count` (+1 on commit), new `rebirth.lifeId` (`life-{count+1}`), `records.bestiary`, `records.collection`, `records.achievements` & lifetime claim ledger. |
| **D3** | **Legacy Formula & Scope** | Bounded hyperbolic curve: `B(R) = Bmax * R / (R + K)` with **`Bmax = 0.50`** (+50% cap) and **`K = 4`** (`R=1: +10%`, `R=2: +16.7%`, `R=4: +25%`). **Single modifier scope:** Gathering Speed (`miningSpeed`, `woodcuttingSpeed`, `fishingSpeed`) with sourceId `'legacy:rebirth'`. Does NOT boost combat damage, EXP, or loot rates. |
| **D4** | **Home / World / Quests on Rebirth** | **Reset per-life:** Home Storage (cleared — no cross-life item smuggling), Forge Level (`1`), Farm Plots (empty), World `currentAreaId` (`starting_home`) & `discoveredAreaIds` (`['starting_home', 'whispering_forest']`), and Quests (reset to `'active'`, `progress: 0`). Lifetime Achievements stay permanently unlocked and cannot be re-claimed. |
| **D5** | **Balance Harness & Values** | Keep P1–P3 content curves/prices as V1 production baseline; verify with headless balance harness (`tests/balance/balance-harness.test.ts`) measuring output/hr, EXP/hr, Gold/hr, and inventory pressure across Life-only vs Combat, active vs repeat vs offline (same RNG seed), and Legacy `R=0/1/4`. Record summary in `docs/spec/v1-balance-report.md`. |
| **D6** | **Save Import / Export** | Pure JSON `SaveEnvelope` export/validation in `src/core/save-io.ts` + browser download/upload adapter in `src/adapters/file-io.ts`. Rejects malformed JSON, invariant violations, or unknown future schema versions (`>= 7`) without touching current save. UI requires explicit confirmation before replacing save and preserves previous save in IndexedDB `backup`. |
| **D7** | **Migration Policy (`v5 -> v6`)** | Full deterministic migration chain `v1 -> v2 -> v3 -> v4 -> v5 -> v6` backed by stored fixtures (`tests/migration/fixtures/v1.json`..`v5.json`). `v5 -> v6` initializes `rebirth: { count: 0, lifeId: 'life-1', history: [] }` and `records.lifetimeClaimedAchievements`. Unknown `schemaVersion >= 7` rejected without overwriting primary/backup. |
| **D8** | **Browser Support Matrix** | Modern Chromium / Safari / Firefox supporting IndexedDB + Web Locks API (`navigator.locks`), with clear lock-denied / storage-error halt banners when unavailable or held by another tab. |
| **D9** | **V1 Acceptance Gate** | Automated `tests/regression/v1-acceptance.test.ts` covering all 5 P4 Review Focuses (stale preview rejection, failed commit rollback, lifetime achievement dedup, tampered/future import rejection, pending loot discard confirmation) + full V1 loop. Manual browser checks are listed explicitly and never marked passed unless actually executed in a browser. |

## Pending Loot & Stale Preview Policy (Review Focus #1, #2, #5)

- `previewRebirth(state)` is a pure read-only query returning `{ eligible, reasons, revision, currentLifeId, nextLifeId, nextRebirthCount, legacyBonusBefore, legacyBonusAfter, hasPendingLoot, origins, keep[], lose[] }`.
- `CONFIRM_REBIRTH { previewRevision, originId, confirmDiscardPendingLoot?: boolean }`:
  - Rejects with `requirement_not_met` if `previewRevision !== state.revision` (stale preview).
  - Rejects with `pending_loot_unclaimed` if `state.pendingLoot !== null && !confirmDiscardPendingLoot`.
  - Runs inside a single atomic transaction; if IndexedDB commit fails, coordinator halts with `storage_error` and old Life + `rebirth.count` remain untouched.
