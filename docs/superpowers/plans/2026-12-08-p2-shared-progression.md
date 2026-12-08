# MindsIsekai P2 Shared Progression Plan (Gated)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Status: GATED.** P2 is a Candidate Specification (GDD Rev.04 p.12, p.19, p.22). Task 0 must produce an approved `docs/spec/p2-shared-progression-decisions.md` before Task 1 starts. Values marked *proposed* below are inputs for that review, not decisions. After Task 0, expand each task to full TDD steps (exact assertions with the approved values) in the same style as the P1 plan.

**Goal:** Let supported activities run unattended through the same resolvers: online Repeat (AFK), auto gathering, online auto combat, bounded FIFO Activity Queue, and opt-in offline reconciliation for Mining, Woodcutting and deterministic production, with no duplicate rewards across crash/reload.

**Architecture:** Add a simulation cursor and a pure reconciliation function to the core: `reconcileOffline(state, wallNowMs, policy) -> { nextState, summary, events }` that drives the existing `TICK` handlers across event boundaries. Repeat, Wait and Queue are activity-engine policies, not new resolvers. The coordinator gains a wall-clock adapter, checkpoint cadence and an offline-summary read model.

**Tech Stack:** Unchanged. No new dependencies.

**Spec:** GDD Rev.04 pp.6 (Auto Combat), 9 (repeat/stop), 10 (batch/repeat production), 12 (Idle & Offline), 15 (idle throughput), 19 (time policies), 22 (P2 boundary). Prerequisite: P1 complete (V01–V20 green).

## Global Constraints (from GDD, already fixed)

- Idle uses the same resolver as manual play; mode multiplier `1.0` unless the decisions doc says otherwise.
- Offline: opt-in; allowlist starts with Mining, Woodcutting, deterministic production. **No offline combat.**
- `rawElapsed = max(0, wallNow − cursor)`; `eligible = min(rawElapsed, cap)`. Negative clock: no rewind, no reward, anomaly warning.
- Excess over cap is discarded after a successful reconciliation commit; cursor moves forward only and reaches `wallNow`.
- Reconciliation checkpoints store `reconciliationId`, `target`, `eligibleEnd`, `processedMs` so the cap is never recomputed.
- Unsupported combat on hide/close: freeze as `paused`; explicit resume; queue does not auto-start another entry instead.
- Queue: bounded FIFO; head starts only when eligible and slot free; blocked head shows reason and needs explicit skip/resume; not parallel workers. Offline queue needs both queue-level and entry-level permission.
- Gathering repeat default: Stop when depleted; Wait is an optional policy.
- Production repeat stops when inputs run out or output does not fit.
- Summary shows elapsed, eligible, excluded, outputs, EXP, costs, completed actions, stop reason — from committed results only.
- State and cursor commit in one transaction.

## Task 0: Decision Gate — `docs/spec/p2-shared-progression-decisions.md`

Confirm each item with the user (use the `grilling` skill or a review session). Record values with the same table style as the P1 decisions doc.

| # | Open decision (GDD p.22) | Proposed starting point |
| --- | --- | --- |
| D1 | Offline cap | *proposed* `8 h` |
| D2 | Offline allowlist | Mining, Woodcutting, `smelt_iron_ingot`; RNG-free recipes only |
| D3 | Clock-gap policy: negative gap, long gap threshold, monotonic anchor on resume | *proposed* negative → anomaly + 0 reward; gap > cap → cap applies |
| D4 | Checkpoint cadence for partial progress | GDD suggests `1,000 ms`; confirm after profiling |
| D5 | Repeat modes per activity kind (`once`, `repeat_until_stop`, `repeat_n`) | *proposed* `once` + `repeat_until_stop` only |
| D6 | Wait-on-depleted policy available in P2? | *proposed* Stop only (Wait deferred) |
| D7 | Queue bound and entry types | *proposed* `5` entries; gather/craft only (no combat entries) |
| D8 | Auto combat: skill priority source, stop conditions (HP %, pending loot, kill goal) | *proposed* fixed priority `guard if HP<40%` → `slash` → `basic_attack`; stop on pending loot, HP below threshold, goal reached |
| D9 | Mode efficiency (active vs repeat vs offline) | `1.0` everywhere |
| D10 | Lifecycle for unsupported combat on hide | freeze `paused` (P1 behavior kept) |
| D11 | Offline consent UX: per save, per activity, or both | *proposed* per save toggle + allowlist |
| D12 | Save schema `v2 -> v3` contents | cursor, repeat config, queue, reconciliation checkpoint, consent |

- [ ] Write decisions doc, get explicit approval, update `AGENTS.md` P2 status.

## Review Focus (pin in the owning task once values are approved)

1. Crash after reconciliation computed but before commit → next load reconciles the same interval once (Task 5).
2. Clock moved backwards between sessions → zero reward, anomaly shown, cursor not rewound (Task 5).
3. Gap larger than cap → only `cap` simulated; re-opening does not claim the excess again (Task 5).
4. Queue head blocked by full bag offline → queue stops with reason; does not skip to the next entry (Task 4).
5. Same seed + same initial state: online repeat for N ms == offline reconciliation for N ms (Task 8).

## File Structure (planned)

```text
src/core/
  repeat.ts            # Repeat policy inside activity engine (once / repeat_until_stop)
  queue.ts             # Bounded FIFO queue: enqueue, remove, skip, advance at safe boundary
  auto-combat.ts       # Priority-based skill chooser using existing useCombatSkill
  simulation.ts        # advanceSimulation(draft, deltaMs) — single entry used by TICK and reconciliation
  reconciliation.ts    # reconcileOffline + checkpoint identity + summary model
  migration.ts         # + migrateV2ToV3
src/adapters/clock.ts  # + wall clock (Date.now) alongside monotonic clock
src/app/coordinator.ts # load → reconcile → commit → publish summary; checkpoint cadence
src/ui/components/     # RepeatToggle, QueuePanel, OfflineConsent, OfflineSummaryDialog, AutoCombatControls
tests/core/{repeat,queue,auto-combat,reconciliation}.test.ts
tests/regression/p2-regression.test.ts   # E01–E15 equivalence & recovery
```

## Tasks (expand after Task 0)

### Task 1: Simulation entry point refactor
Extract `advanceSimulation(draft, deltaMs, nowMs): DomainEvent[]` from `TICK` (respawn → encounter → activity, unchanged order). Pure move; existing tests must stay green. Produces the single function reconciliation reuses.

### Task 2: Repeat (AFK) for gathering and production
`ActivitySessionState` gains `repeat: 'once' | 'repeat_until_stop'` and `cycleIndex`; action identity becomes `sessionId + ':' + cycleIndex` (GDD p.19). Leftover elapsed after a completion carries into the next cycle; each cycle re-validates; stop reasons as P1. Switching Manual → Auto only at a safe boundary (no overlapping pending action).
Key tests: `repeat mining 3 cycles in one 15,000 ms tick yields 3 ore then node_depleted`; `production repeat stops with missing_inputs`; `cycle IDs never repeat across reload`.

### Task 3: Online auto combat
`autoCombat: { enabled; stopRules }` on the encounter; chooser picks the first eligible skill by D8 priority each time the player action slot is empty; uses `useCombatSkill` unchanged. Stops per D8 and never runs while hidden/offline.
Key tests: `auto combat never bypasses cooldowns`; `stops on pending loot`; `paused by lifecycle stays paused after reload`.

### Task 4: Activity Queue
`queue: { entries: QueueEntry[]; offlineAllowed: boolean }`, bound from D7. Head starts at a safe boundary when idle and eligible; blocked head records reason and waits for `SKIP_QUEUE_HEAD` / `RESUME_QUEUE`.
Key tests: `bound enforced`; `blocked head does not auto-skip`; `queue entry starts only after current activity completes`.

### Task 5: Cursor & offline reconciliation core
`simulationCursor: { wallMs: number }`, `reconciliation: { id; targetWallMs; eligibleEndMs; processedMs } | null`. `reconcileOffline(state, wallNowMs, policy)` implements GDD p.12 steps; unsupported activities/encounters stay paused; world respawn may advance per policy; summary built from staged result.
Key tests: Review Focus 1–3; `non-allowlisted activity gets zero offline progress`; `combat never progresses offline`.

### Task 6: Save v2 → v3 migration
Deterministic; defaults: repeat `once`, empty queue, cursor = `savedAtMs`, consent off.
Key tests: `v1 → v2 → v3 chain`; `unknown version rejected without overwrite`.

### Task 7: Coordinator & UI
Load → acquire lock → parse/migrate → reconcile (if consent) → durable commit → publish summary. Checkpoint cadence per D4. UI: repeat toggle, queue panel, consent setting, summary dialog (read-only; opening it grants nothing), auto combat controls, clock anomaly banner.

### Task 8: P2 regression & equivalence suite
E01–E15: online-vs-offline equivalence for each allowlisted activity, cap, negative clock, crash-before-commit, queue stop reasons, auto combat stop rules, reload correctness. Manual browser check: close tab 2 min with consent → summary; clock change via OS → anomaly.
