# P2 Shared Progression — Confirmed Decisions (D1–D12)

> **Status:** Approved baseline for P2 Shared Progression implementation (2026-12-08)
> **Parent Spec:** [MindsIsekai_Web_RPG_Prototype_GDD.pdf](./MindsIsekai_Web_RPG_Prototype_GDD.pdf) (Rev.04 · pp.6, 9–10, 12, 15, 19, 22)
> **Plan:** [2026-12-08-p2-shared-progression.md](../superpowers/plans/2026-12-08-p2-shared-progression.md)

---

## Confirmed Decision Boundaries (D1–D12)

| # | Decision | Confirmed Value / Policy |
| --- | --- | --- |
| **D1** | Offline cap | **`8 hours`** (`28,800,000 ms`) |
| **D2** | Offline allowlist | `Mining` (`starter_ore_vein`), `Woodcutting` (`starter_oak_tree`), and deterministic (RNG-free) production recipes (`smelt_iron_ingot`, `craft_iron_pickaxe`, `craft_iron_axe`, `craft_iron_sword`). **Offline Combat is NOT supported.** |
| **D3** | Clock-gap policy | Negative clock (`wallNow < cursor`): `0` reward, no cursor rewind, surface `clockAnomaly = true`. Gap > cap: simulate `min(rawElapsed, cap)`, discard excess after durable commit, advance cursor to `wallNow`. |
| **D4** | Checkpoint cadence | **`1,000 ms`** for partial progress durability checkpoints (foreground auto-tick persists on state transitions and at `>= 1,000 ms` partial cadence). |
| **D5** | Repeat modes | `once` and `repeat_until_stop` only (no `repeat_n` in P2). Switching Manual -> Auto applies at a safe boundary without overlapping pending actions. |
| **D6** | Wait-on-depleted | **Wait** (amended 2026-12-09 after playtest `23cf7873`, where repeat stopped 48 times on depletion and 4 h of idle time earned nothing). A `repeat_until_stop` gather whose node is depleted stays `running` and waits for the respawn; it earns no progress while waiting and starts the next cycle at the exact respawn boundary, online and offline alike (D9). It never yields to the queue: the player stops it. It may be paused and resumed while waiting. `once` gathers still cannot start on a depleted node. Repeat still stops on `inventory_full`. (Was: stop only, wait deferred.) |
| **D7** | Activity Queue bound & types | Bounded FIFO with max **`5` entries**; supports `gather` and `craft` only (no combat entries). Blocked head stops with reason and requires explicit `SKIP_QUEUE_HEAD` or `RESUME_QUEUE`. |
| **D8** | Online Auto Combat | Fixed skill priority: `guard` when a boss skill is telegraphed, Guard is off cooldown, its `800 ms` cast resolves before the hit, and current `guarded` time would not already cover it (amended 2026-12-09) -> `guard` (when `currentHp / maxHp < 0.40` and not currently `guarded` and off cooldown) -> `slash` (off cooldown) -> `basic_attack`. Stop rules: HP below `minHpRatio` (default `0.25`), Pending Loot created, or optional `killGoal` reached. A `low_hp` stop also **pauses the encounter** so the player is never left in a running fight without control (amended 2026-12-09 after playtest `23cf7873`). **Online only.** |
| **D9** | Mode efficiency | **`1.0`** across Manual, Repeat, and Offline when context is identical. |
| **D10** | Unsupported combat on hide | **Freeze as `paused`** (retains P1 lifecycle behavior; queue never auto-starts another activity while combat is paused). |
| **D11** | Offline consent UX | **Opt-in toggle per Save** (default `false`), enforced alongside the D2 allowlist; offline queue execution requires both queue-level and entry-level `offlineAllowed: true`. |
| **D12** | Save schema `v2 -> v3` | Adds `simulationCursor`, `activity.repeat` / `cycleIndex`, `queue`, `autoCombat`, `offlineConsent`, and `reconciliation` checkpoint; deterministic `v1 -> v2 -> v3` migration chain. |
