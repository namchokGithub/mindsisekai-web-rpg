# MindsIsekai P0 Foundation (Playable Mining Prototype) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the P0 Foundation playable Web RPG mining prototype (`New Game -> Mining Once -> Commit Reward -> Respawn -> Inventory -> Save/Reload`) with an engine-first headless TypeScript core, durable IndexedDB persistence, single-writer protection, and a thin React UI.

**Architecture:** Four-layer unidirectional architecture from the GDD: `React UI` (read model + user intent) -> `Application Coordinator` (serialized command queue, simulation clock driver, durable commit before publish) -> `Headless Game Core` (pure TypeScript domain rules, immutable content definitions, canonical state, invariants) <-> `Platform Adapters` (explicit clock, browser lifecycle, IndexedDB versioned storage with backup/CAS, exclusive writer lock). Every state mutation flows through `Validate -> Stage State/Events -> Check Invariants -> Durable Commit -> Publish`.

**Tech Stack:** Pure TypeScript (Game Core), React + Vite (Frontend/Build), pnpm (Package Manager), Vitest (Unit & Regression Testing), IndexedDB + Web Locks API (Local Persistence & Writer Protection). Styling, routing, state management libraries, and deployment are intentionally unlocked in P0 (use plain CSS and React local state bound to Coordinator snapshots).

**Spec:** `docs/spec/MindsIsekai_GDD_V1_Prototype_Rev03.pdf`

## Roadmap Scope Note

This plan covers **P0 — Foundation / Playable Mining Prototype** (`P0-01` through `P0-06`), which is the only milestone with Approved Decisions (`D01–D09`). Milestones **P1 (Vertical Slice)**, **P2 (Shared Progression / AFK & Offline)**, **P3 (V1 Expansion)**, and **P4 (V1 Playable / Rebirth)** are Candidate Specifications and must each receive a Consistency Review and their own separate implementation plan after P0 passes its acceptance gate.

## Global Constraints

- **Engine-first:** Pure TypeScript Headless Game Core with zero imports from `react`, DOM APIs, or `indexedDB`.
- **Single-player Web Prototype:** No backend service, authentication, cloud database, multiplayer, pixel renderer, sprite animation, spatial map, or desktop idle mode.
- **UI boundary:** UI only dispatches user Intent commands and renders Committed State; UI never mutates state or awards EXP/Loot directly.
- **Transaction pipeline:** `Validate -> Stage State/RNG/Events -> Check Invariants -> Durable Commit -> Publish`.
- **Time model:** Explicit elapsed/event-driven simulation; never calculate rewards from FPS or timer callback counts.
- **P0 Time Policy:** Foreground only; no offline rewards; offline gaps do not advance World or Activity; partial progress loads as `paused` and requires manual `Resume`.
- **P0 Prototype Fixture values (not production balance):**
  - Mining Duration / Yield: `5,000 ms` / `1 Ore`
  - Character / Mining EXP: `10` / `5` per completed cycle
  - Node: `2 Charges`; consumes `1` per completed cycle; Respawn `10,000 ms` after depleted (`0` charges)
  - Inventory: `2 Slots`; `Stack Limit 10`; starts empty
  - Activity: `Once`; supports `Start / Pause / Resume / Stop`; NO Auto Repeat, NO AFK, NO Activity Queue
  - Character Creation: Name input + fixed default P0 Origin
- **Persistence & Recovery:** Versioned local IndexedDB snapshot, previous valid backup, Exclusive Writer + Transactional Save Identity/Revision CAS. On storage failure, halt mutation and preserve the last committed state.
- **Git Policy:** Per `AGENTS.md`, do not run `git commit` or `git push` unless explicitly requested by the user; commit steps below specify the Conventional Commit message to use when committing is approved.

## Review Focus

1. **Oversized elapsed tick on `Once` mining (e.g., `deltaMs = 15_000`):** Must complete at most one mining cycle (`1 Ore`, `+10` Character EXP, `+5` Mining EXP, `-1` Charge), stop the activity cleanly, and never auto-repeat or leak excess progress into a second cycle. *(Pinned in Task 3)*
2. **Inventory full at start or completion boundary (`2` slots x `10` Ore = `20` Ore):** Must block reward commit without consuming a node charge or awarding Character/Mining EXP, and record stop reason `inventory_full`. *(Pinned in Task 3)*
3. **Reload mid-progress or immediately after completion:** Reloading mid-progress restores exact `elapsedMs` in `paused` state with zero offline advancement; reloading after completion never duplicates Ore, EXP, or charge deduction for the same `actionId`. *(Pinned in Task 5)*
4. **IndexedDB write failure or corrupted primary snapshot:** A failed write leaves in-memory committed state unchanged and surfaces an error without phantom rewards; a corrupted primary snapshot on load falls back to the previous valid backup. *(Pinned in Task 4 & Task 5)*
5. **Concurrent writer / stale revision conflict:** A second writer without the exclusive lock or committing with an outdated `(saveId, revision)` is rejected by CAS so saves cannot silently overwrite each other. *(Pinned in Task 4 & Task 5)*

---

## File Structure

```text
package.json                        # pnpm manifest, React/Vite/TypeScript/Vitest scripts
tsconfig.json                       # Strict TypeScript config
vite.config.ts                      # Vite + Vitest configuration
index.html                          # Web entry HTML
src/
  main.tsx                          # Composition root wiring adapters, coordinator, and React UI
  core/
    types.ts                        # Canonical state, command, event, envelope, and stop reason types
    definitions.ts                  # Immutable P0 Content Registry (Origin, Ore, Node, Mining Activity)
    initial-state.ts                # Canonical initial GameState factory
    clock.ts                        # Pure explicit elapsed-time clamping helper
    invariants.ts                   # Canonical state invariant assertions
    inventory.ts                    # Pure slot capacity check and atomic stack insertion
    mining.ts                       # Mining lifecycle (Start/Pause/Resume/Stop), completion, respawn
    transaction.ts                  # Pure Validate -> Stage -> Check Invariants pipeline
  adapters/
    clock.ts                        # ClockAdapter interface, SystemClockAdapter, ManualClockAdapter
    storage.ts                      # StorageAdapter, IndexedDbStorageAdapter (CAS + backup), InMemoryStorageAdapter
    writer-lock.ts                  # WriterLockAdapter, WebLocksWriterAdapter, MemoryWriterLockAdapter
    lifecycle.ts                    # LifecycleAdapter, BrowserLifecycleAdapter (visibilitychange/pagehide)
  app/
    coordinator.ts                  # Serialized command queue, durable commit before publish, foreground loop
  ui/
    App.tsx                         # Top-level view switcher (Main Menu vs Gameplay) and coordinator subscription
    App.css                         # Minimal readable layout styles
    components/
      MainMenu.tsx                  # New Game (name + fixed Origin), Continue, recovery/lock banners
      CharacterPanel.tsx            # Name, Origin, Character EXP, Mining EXP
      MiningPanel.tsx               # Node charges, respawn timer, progress bar, Start/Pause/Resume/Stop, stop reason
      InventoryPanel.tsx            # 2 inventory slots with stack counts (qty / 10)
      EventLogPanel.tsx             # Committed event log
tests/
  core/
    foundation.test.ts              # P0-01 definitions & canonical initial state tests
    transaction.test.ts             # P0-02 clock, command validation, invariant & staging tests
    mining.test.ts                  # P0-03 mining boundary, inventory full, respawn, lifecycle tests
  adapters/
    persistence.test.ts             # P0-04 IndexedDB/storage CAS, backup recovery, writer lock tests
  app/
    coordinator.test.ts             # P0-04/05 serialization, reload pause, no duplicate reward, failure halt tests
  ui/
    app.test.tsx                    # P0-05 UI intent dispatch and committed-state rendering tests
  regression/
    p0-regression.test.ts           # P0-06 T01–T16 end-to-end P0 acceptance regression suite
```

---

### Task 1 (P0-01): Foundation — Project Setup, Content Definitions & Canonical Initial State

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`
- Create: `src/core/types.ts`
- Create: `src/core/definitions.ts`
- Create: `src/core/initial-state.ts`
- Test: `tests/core/foundation.test.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - `src/core/types.ts`: `GameState`, `CharacterState`, `InventoryState`, `InventorySlot`, `MiningNodeState`, `ActivityStatus` (`'idle' | 'running' | 'paused'`), `ActivitySessionState`, `StopReason` (`'completed' | 'user_stopped' | 'inventory_full' | 'node_depleted' | 'lifecycle_paused'`), `GameCommand`, `DomainEvent`, `SaveEnvelope` (`schemaVersion: 1`, `saveId`, `revision`, `savedAtMs`, `state`)
  - `src/core/definitions.ts`: `P0_DEFINITIONS` (frozen object containing `originId: 'wanderer'`, `oreItemId: 'iron_ore'`, `nodeId: 'starter_ore_vein'`, `miningDurationMs: 5000`, `miningYieldQty: 1`, `characterExpPerCycle: 10`, `miningExpPerCycle: 5`, `nodeMaxCharges: 2`, `nodeChargeCost: 1`, `nodeRespawnMs: 10000`, `inventorySlotCount: 2`, `inventoryStackLimit: 10`)
  - `src/core/initial-state.ts`: `createInitialGameState(input: { characterName: string; saveId: string; nowMs: number }): GameState`

- [ ] **Step 1: Scaffold Vite + React + TypeScript + Vitest workspace with pnpm**

Initialize `package.json` with `react`, `react-dom`, `typescript`, `vite`, `@vitejs/plugin-react`, `vitest`, `jsdom`, `@testing-library/react`, `fake-indexeddb`, and scripts: `dev`, `build`, `test`, `test:run`, `typecheck`. Add strict `tsconfig.json`, `vite.config.ts`, and `index.html`.
*(Obtain user approval before installing dependencies per `AGENTS.md` Dependency Rules.)*

- [ ] **Step 2: Write the failing foundation test**

In `tests/core/foundation.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { P0_DEFINITIONS } from '../../src/core/definitions';
import { createInitialGameState } from '../../src/core/initial-state';

describe('P0-01 Foundation', () => {
  it('exposes immutable P0 prototype fixture constants', () => {
    expect(P0_DEFINITIONS.miningDurationMs).toBe(5000);
    expect(P0_DEFINITIONS.miningYieldQty).toBe(1);
    expect(P0_DEFINITIONS.characterExpPerCycle).toBe(10);
    expect(P0_DEFINITIONS.miningExpPerCycle).toBe(5);
    expect(P0_DEFINITIONS.nodeMaxCharges).toBe(2);
    expect(P0_DEFINITIONS.nodeChargeCost).toBe(1);
    expect(P0_DEFINITIONS.nodeRespawnMs).toBe(10000);
    expect(P0_DEFINITIONS.inventorySlotCount).toBe(2);
    expect(P0_DEFINITIONS.inventoryStackLimit).toBe(10);
    expect(Object.isFrozen(P0_DEFINITIONS)).toBe(true);
  });

  it('creates canonical initial state with trimmed name, fixed origin, empty inventory, and full node', () => {
    const state = createInitialGameState({
      characterName: '  Aria  ',
      saveId: 'save-001',
      nowMs: 1000,
    });
    expect(state.saveId).toBe('save-001');
    expect(state.revision).toBe(0);
    expect(state.character.name).toBe('Aria');
    expect(state.character.originId).toBe(P0_DEFINITIONS.originId);
    expect(state.character.exp).toBe(0);
    expect(state.skills.mining.exp).toBe(0);
    expect(state.inventory.slots).toEqual([null, null]);
    expect(state.miningNode.charges).toBe(2);
    expect(state.miningNode.respawnRemainingMs).toBe(0);
    expect(state.activity.status).toBe('idle');
    expect(state.activity.elapsedMs).toBe(0);
    expect(state.completedActionIds).toEqual([]);
  });

  it('rejects empty character name', () => {
    expect(() =>
      createInitialGameState({ characterName: '   ', saveId: 'save-001', nowMs: 1000 })
    ).toThrow(/characterName/i);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `pnpm vitest run tests/core/foundation.test.ts`
Expected: FAIL (modules `definitions` / `initial-state` not found).

- [ ] **Step 4: Implement `src/core/types.ts`, `src/core/definitions.ts`, and `src/core/initial-state.ts`**

Define pure serializable data structures in `src/core/types.ts`, `Object.freeze` all P0 fixture constants in `src/core/definitions.ts`, and implement `createInitialGameState` validating non-empty trimmed `characterName` and `saveId`.

- [ ] **Step 5: Run test and typecheck to verify pass**

Run: `pnpm vitest run tests/core/foundation.test.ts && pnpm typecheck`
Expected: PASS (3/3 tests, 0 TS errors).

- [ ] **Step 6: Commit (when approved)**

Suggested message: `feat(core): scaffold P0 project, definitions, and canonical initial state`

---

### Task 2 (P0-02): Core Execution — Clock, Invariants, Commands, Events & Transaction Boundary

**Files:**
- Create: `src/core/clock.ts`
- Create: `src/core/invariants.ts`
- Create: `src/core/transaction.ts`
- Test: `tests/core/transaction.test.ts`

**Interfaces:**
- Consumes: `GameState`, `GameCommand`, `DomainEvent`, `P0_DEFINITIONS` from Task 1
- Produces:
  - `src/core/clock.ts`: `sanitizeElapsedMs(deltaMs: number): number` (returns `0` for `<= 0`, `NaN`, or non-finite values; returns floored finite non-negative integer otherwise)
  - `src/core/invariants.ts`: `assertStateInvariants(state: GameState): void` (throws descriptive Error if slot count !== 2, any stack quantity `< 1` or `> 10`, charges `< 0` or `> 2`, negative EXP/elapsedMs/respawnRemainingMs, or depleted node without respawn timer / non-depleted node with respawn timer)
  - `src/core/transaction.ts`: `TransactionResult` (`{ ok: true; nextState: GameState; events: DomainEvent[] } | { ok: false; reason: string }`) and `executeTransaction(state: GameState, command: GameCommand, nowMs: number, handler: (draft: GameState, cmd: GameCommand, nowMs: number) => DomainEvent[]): TransactionResult`

- [ ] **Step 1: Write the failing core execution tests**

In `tests/core/transaction.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { sanitizeElapsedMs } from '../../src/core/clock';
import { assertStateInvariants } from '../../src/core/invariants';
import { createInitialGameState } from '../../src/core/initial-state';
import { executeTransaction } from '../../src/core/transaction';

describe('P0-02 Core Execution', () => {
  it('clamps invalid or negative elapsed deltas to 0', () => {
    expect(sanitizeElapsedMs(-50)).toBe(0);
    expect(sanitizeElapsedMs(Number.NaN)).toBe(0);
    expect(sanitizeElapsedMs(Number.POSITIVE_INFINITY)).toBe(0);
    expect(sanitizeElapsedMs(125.9)).toBe(125);
  });

  it('rejects invariant violations without mutating original state', () => {
    const initial = createInitialGameState({ characterName: 'Kai', saveId: 's1', nowMs: 100 });
    const result = executeTransaction(
      initial,
      { type: 'TICK', deltaMs: 100 },
      200,
      (draft) => {
        draft.miningNode.charges = -1;
        return [];
      }
    );
    expect(result.ok).toBe(false);
    expect(initial.miningNode.charges).toBe(2);
    expect(initial.revision).toBe(0);
  });

  it('increments revision and returns staged state and events on valid transaction', () => {
    const initial = createInitialGameState({ characterName: 'Kai', saveId: 's1', nowMs: 100 });
    const result = executeTransaction(
      initial,
      { type: 'TICK', deltaMs: 500 },
      600,
      (draft) => {
        draft.lastUpdatedAtMs = 600;
        return [{ type: 'SYSTEM_NOTE', message: 'tick', timestampMs: 600 }];
      }
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.nextState.revision).toBe(1);
      expect(initial.revision).toBe(0);
      expect(result.events).toHaveLength(1);
    }
  });

  it('throws on invalid inventory stack count in assertStateInvariants', () => {
    const state = createInitialGameState({ characterName: 'Kai', saveId: 's1', nowMs: 100 });
    state.inventory.slots[0] = { itemId: 'iron_ore', quantity: 11 };
    expect(() => assertStateInvariants(state)).toThrow(/stack/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run tests/core/transaction.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `clock.ts`, `invariants.ts`, and `transaction.ts`**

Use `structuredClone(state)` inside `executeTransaction` to stage mutations safely, execute `handler`, increment `draft.revision += 1` when state changed or command committed, run `assertStateInvariants(draft)`, and return `{ ok: false, reason }` if validation or invariants throw.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run tests/core/transaction.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit (when approved)**

Suggested message: `feat(core): add explicit clock, state invariants, and transaction boundary`

---

### Task 3 (P0-03): Playable Mining Domain — Inventory, Mining Lifecycle, Completion Boundary & Respawn

**Files:**
- Create: `src/core/inventory.ts`
- Create: `src/core/mining.ts`
- Test: `tests/core/mining.test.ts`

**Interfaces:**
- Consumes: `GameState`, `GameCommand`, `DomainEvent`, `P0_DEFINITIONS`, `sanitizeElapsedMs`, `executeTransaction` from Tasks 1–2
- Produces:
  - `src/core/inventory.ts`: `canAddItem(inventory: InventoryState, itemId: string, quantity: number): boolean`, `addItemToInventory(inventory: InventoryState, itemId: string, quantity: number): void`
  - `src/core/mining.ts`: `dispatchGameCommand(state: GameState, command: GameCommand, nowMs: number): TransactionResult` supporting commands: `START_MINING` (with explicit `actionId: string`), `PAUSE_MINING` (with optional `reason?: 'user' | 'lifecycle'`), `RESUME_MINING`, `STOP_MINING`, `TICK` (`deltaMs: number`)

- [ ] **Step 1: Write the failing mining domain tests (including Review Focus #1 & #2)**

In `tests/core/mining.test.ts`, assert:
1. `START_MINING` transitions `idle -> running` with `actionId` and `elapsedMs = 0`; fails if node has `0` charges (`node_depleted`) or inventory cannot accept `1` Ore (`inventory_full`).
2. `TICK` advances progress by explicit `deltaMs` without completing before `5000 ms` (e.g., `4999 ms` keeps `running`, `0` Ore, `2` charges).
3. Exact Completion Boundary (`5000 ms`): awards `1` Ore, `+10` Character EXP, `+5` Mining EXP, decrements node charges `2 -> 1`, records `actionId` in `completedActionIds`, resets activity to `idle` with `lastStopReason = 'completed'`.
4. **Review Focus #1 (Oversized delta `15000 ms` on Once activity):** Awards exactly `1` Ore, `+10` Character EXP, `+5` Mining EXP, decrements charges `2 -> 1`, and stops cleanly (no auto-repeat, no leftover progress).
5. **Node Depletion & Respawn:** Completing the 2nd charge sets `charges = 0` and `respawnRemainingMs = 10000`. `START_MINING` while `charges === 0` is rejected. Ticking `9999 ms` leaves `charges = 0`, `respawnRemainingMs = 1`. Ticking `+1 ms` (total `10000 ms`) restores `charges = 2`, `respawnRemainingMs = 0`, and awards NO Ore or EXP.
6. **Review Focus #2 (Inventory full at completion boundary):** With `2` slots x `10` Ore (`20` total) when completion triggers, activity stops with `lastStopReason = 'inventory_full'`, `charges` remain unchanged, `character.exp` and `skills.mining.exp` remain unchanged, and inventory remains `20` Ore.
7. **Pause / Resume / Stop:** `PAUSE_MINING` freezes `elapsedMs` across `TICK`s (while node respawn still ticks if depleted); `RESUME_MINING` continues from saved `elapsedMs`; `STOP_MINING` resets `elapsedMs = 0` and sets `lastStopReason = 'user_stopped'` without consuming charge or awarding rewards.
8. **Duplicate `actionId` guard:** Attempting to complete or start with an already-committed `actionId` is rejected with no duplicate rewards.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run tests/core/mining.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `src/core/inventory.ts` and `src/core/mining.ts`**

Implement stack-first insertion up to `P0_DEFINITIONS.inventoryStackLimit` (`10`) across `P0_DEFINITIONS.inventorySlotCount` (`2`) slots. In `mining.ts`, route all commands through `executeTransaction`:
- `TICK` advances `miningNode.respawnRemainingMs` when `charges === 0` (restoring `charges = 2` at `0` without granting rewards), and advances `activity.elapsedMs` only when `activity.status === 'running'`.
- At `elapsedMs >= 5000`, verify `!completedActionIds.includes(actionId)`, `charges >= 1`, and `canAddItem(inventory, 'iron_ore', 1)` BEFORE mutating anything; if inventory is full, stop with `inventory_full` and emit `MINING_STOPPED` without touching charges or EXP.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run tests/core/mining.test.ts`
Expected: PASS (all mining domain & Review Focus #1/#2 tests pass).

- [ ] **Step 5: Commit (when approved)**

Suggested message: `feat(core): implement P0 mining domain, inventory stacking, EXP, and node respawn`

---

### Task 4 (P0-04): Browser Persistence & Platform Adapters — IndexedDB, Backup Recovery, CAS & Writer Lock

**Files:**
- Create: `src/adapters/clock.ts`
- Create: `src/adapters/storage.ts`
- Create: `src/adapters/writer-lock.ts`
- Create: `src/adapters/lifecycle.ts`
- Test: `tests/adapters/persistence.test.ts`

**Interfaces:**
- Consumes: `GameState`, `SaveEnvelope`, `assertStateInvariants` from Tasks 1–2
- Produces:
  - `src/adapters/clock.ts`: `ClockAdapter` (`now(): number`), `SystemClockAdapter`, `ManualClockAdapter`
  - `src/adapters/storage.ts`: `LoadResult` (`{ status: 'empty' } | { status: 'ok'; envelope: SaveEnvelope; recoveredFromBackup: boolean } | { status: 'corrupted'; reason: string }`), `StorageAdapter` (`load(): Promise<LoadResult>`, `commit(envelope: SaveEnvelope, expectedRevision: number | null): Promise<void>`, `clear(): Promise<void>`), `IndexedDbStorageAdapter`, `InMemoryStorageAdapter`
  - `src/adapters/writer-lock.ts`: `WriterLockHandle` (`release(): Promise<void>`), `WriterLockAdapter` (`acquire(lockName: string): Promise<WriterLockHandle | null>`), `WebLocksWriterAdapter`, `MemoryWriterLockAdapter`
  - `src/adapters/lifecycle.ts`: `LifecycleAdapter` (`subscribe(onHidden: () => void): () => void`), `BrowserLifecycleAdapter`

- [ ] **Step 1: Write the failing persistence & writer-lock tests (including Review Focus #4 & #5)**

In `tests/adapters/persistence.test.ts` (using `fake-indexeddb/auto` for real IndexedDB semantics):
1. Saves initial `SaveEnvelope` (`revision: 0`, `expectedRevision: null`) and reloads identical state.
2. Rotates previous valid `current` snapshot into `backup` atomically inside the same IndexedDB readwrite transaction when committing `revision: 1` (`expectedRevision: 0`).
3. **Review Focus #5 (Save Identity / Revision CAS):** Rejects commit when `expectedRevision` does not match stored `revision` or when `saveId` mismatches an existing save unless starting an explicit new game, leaving stored snapshot untouched.
4. **Review Focus #4 (Backup Recovery):** When `current` record in IndexedDB is corrupted (invalid JSON shape or fails `assertStateInvariants`), `load()` recovers from `backup` and returns `{ status: 'ok', envelope: backupEnvelope, recoveredFromBackup: true }`.
5. **Writer Lock Exclusivity:** `MemoryWriterLockAdapter` (and `WebLocksWriterAdapter` when `navigator.locks` is available) grants lock to first holder, returns `null` to concurrent second holder, and grants again after `release()`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run tests/adapters/persistence.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `clock.ts`, `storage.ts`, `writer-lock.ts`, and `lifecycle.ts`**

In `IndexedDbStorageAdapter`: store keys `'current'` and `'backup'` in object store `'saves'` inside a single `readwrite` transaction; verify `existing.saveId === envelope.saveId && existing.revision === expectedRevision` before overwriting (except when `expectedRevision === null` for explicit New Game), copy valid `existing` to `'backup'`, then write `envelope` to `'current'`. Validate loaded envelopes with `assertStateInvariants`.
In `WebLocksWriterAdapter`: use `navigator.locks.request(lockName, { ifAvailable: true }, ...)` holding a deferred promise until `release()` is called.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run tests/adapters/persistence.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit (when approved)**

Suggested message: `feat(adapters): add IndexedDB CAS storage with backup recovery, writer lock, and lifecycle adapters`

---

### Task 5 (P0-05): Application Coordinator & Playable Web UI

**Files:**
- Create: `src/app/coordinator.ts`
- Create: `src/ui/App.tsx`, `src/ui/App.css`, `src/main.tsx`
- Create: `src/ui/components/MainMenu.tsx`
- Create: `src/ui/components/CharacterPanel.tsx`
- Create: `src/ui/components/MiningPanel.tsx`
- Create: `src/ui/components/InventoryPanel.tsx`
- Create: `src/ui/components/EventLogPanel.tsx`
- Test: `tests/app/coordinator.test.ts`
- Test: `tests/ui/app.test.tsx`

**Interfaces:**
- Consumes: `dispatchGameCommand`, `createInitialGameState`, `P0_DEFINITIONS`, `ClockAdapter`, `StorageAdapter`, `WriterLockAdapter`, `LifecycleAdapter` from Tasks 1–4
- Produces:
  - `src/app/coordinator.ts`: `CoordinatorSnapshot` (`{ status: 'menu' | 'ready' | 'lock_denied' | 'storage_error'; state: GameState | null; events: DomainEvent[]; recoveredFromBackup: boolean; errorMessage: string | null }`), `GameCoordinator` (`init(): Promise<void>`, `newGame(characterName: string): Promise<void>`, `continueGame(): Promise<void>`, `dispatch(command: GameCommand): Promise<boolean>`, `tick(deltaMs: number): Promise<void>`, `getSnapshot(): CoordinatorSnapshot`, `subscribe(listener: () => void): () => void`, `dispose(): Promise<void>`)
  - `src/ui/App.tsx`: `App({ coordinator }: { coordinator: GameCoordinator })`

- [ ] **Step 1: Write the failing coordinator tests (including Review Focus #3, #4, #5)**

In `tests/app/coordinator.test.ts`, assert:
1. **Command serialization:** Concurrent `dispatch` calls execute strictly sequentially without race conditions.
2. **Durable Commit before Publish (Review Focus #4):** When `StorageAdapter.commit` rejects, `coordinator.getSnapshot().state` remains at the last committed state (no phantom Ore/EXP), `status` becomes `'storage_error'`, and further mutations are halted.
3. **Reload mid-progress (Review Focus #3):** Save while mining at `2500 ms`, create a new `GameCoordinator` instance over the same storage with clock advanced by `+60000 ms`, call `init()` + `continueGame()` -> `activity.status === 'paused'`, `activity.elapsedMs === 2500`, `0` Ore awarded (no offline progress).
4. **Reload after completion (Review Focus #3):** Complete a mining cycle (`1` Ore, `10` char EXP, `5` mining EXP), reload into a new `GameCoordinator` -> state has exact same `1` Ore / `10` / `5` and replaying the same `actionId` is rejected.
5. **Lifecycle hidden pause:** Triggering `LifecycleAdapter` hidden callback pauses an active mining session and durably commits the paused checkpoint.
6. **Writer lock denial (Review Focus #5):** If `WriterLockAdapter.acquire` returns `null`, `coordinator.getSnapshot().status === 'lock_denied'` and dispatches are blocked.

- [ ] **Step 2: Write the failing UI component tests**

In `tests/ui/app.test.tsx` (using `@testing-library/react` + `jsdom`), assert:
1. Main Menu lets user enter a character name and click `New Game`, transitioning to Gameplay view showing name, fixed Origin, `2 / 2` Node Charges, `0 / 5,000 ms` progress, and `2` empty inventory slots.
2. Clicking `Start Mining` dispatches `START_MINING` through `GameCoordinator` and enables `Pause` / `Stop` controls; clicking `Pause` transitions to `Resume`.
3. UI displays committed Ore stack, Character/Mining EXP, Stop Reason, and Event Log entries without mutating state directly.

- [ ] **Step 3: Run tests to verify they fail**

Run: `pnpm vitest run tests/app/coordinator.test.ts tests/ui/app.test.tsx`
Expected: FAIL (modules not found).

- [ ] **Step 4: Implement `src/app/coordinator.ts`, React UI components, and `src/main.tsx`**

In `GameCoordinator`:
- Serialize all state-changing operations through an internal promise chain (`enqueue`).
- On `continueGame()`, if loaded `state.activity.status === 'running'`, normalize via a committed `PAUSE_MINING` (reason `'lifecycle'`) so partial progress always resumes manually.
- In `dispatch()`, run `dispatchGameCommand`, persist via `storage.commit(nextEnvelope, currentRevision)`, and ONLY update `this.state` + notify subscribers after `commit` resolves. On storage error, set `status = 'storage_error'` and halt further mutations.
- Keep `src/ui/` strictly thin: read `useSyncExternalStore` on `coordinator`, render panels, and call `coordinator.newGame / continueGame / dispatch`.

- [ ] **Step 5: Run tests and typecheck to verify pass**

Run: `pnpm vitest run tests/app/coordinator.test.ts tests/ui/app.test.tsx && pnpm typecheck`
Expected: PASS.

- [ ] **Step 6: Commit (when approved)**

Suggested message: `feat(app,ui): add GameCoordinator and playable P0 mining web UI`

---

### Task 6 (P0-06): Regression Suite (T01–T16), Browser Verification, Build & Documentation

**Files:**
- Create: `tests/regression/p0-regression.test.ts`
- Modify: `AGENTS.md` (update implementation status, verified commands, and actual file structure after P0 ships)
- Modify: `README.md` (add P0 local run & test instructions)

**Interfaces:**
- Consumes: All modules from Tasks 1–5
- Produces: Complete `T01–T16` automated P0 regression verification suite covering every P0 Acceptance Gate criterion

- [ ] **Step 1: Write the T01–T16 regression suite in `tests/regression/p0-regression.test.ts`**

Map each test case explicitly by ID (`T01`–`T16`):
- `T01`: New Game creates valid canonical state with fixed Origin and empty 2-slot inventory
- `T02`: Mining completes accurately at `5,000 ms` boundary (`+1` Ore, `+10` Char EXP, `+5` Mining EXP, `-1` Charge)
- `T03`: Mining does NOT complete at `4,999 ms`
- `T04`: Oversized single tick (`15,000 ms`) completes Once only (no auto-repeat)
- `T05`: Pause freezes mining progress; Resume continues from exact `elapsedMs`
- `T06`: Stop cancels active mining with `user_stopped` and zero charge/EXP loss
- `T07`: Node depletes at `0` charges and blocks `START_MINING` with `node_depleted`
- `T08`: Node respawns to `2` charges after `10,000 ms` without granting rewards
- `T09`: Inventory stacks up to `10` per slot across `2` slots (`20` Ore max)
- `T10`: Full inventory (`20` Ore) blocks mining completion without losing charge or awarding EXP (`inventory_full`)
- `T11`: Reload mid-progress restores exact progress as `paused` with zero offline advancement
- `T12`: Reload after completion produces zero duplicate rewards or duplicate charge deduction
- `T13`: Duplicate `actionId` replay is rejected idempotently
- `T14`: Primary IndexedDB snapshot corruption recovers from previous valid backup
- `T15`: Storage write failure halts mutations and preserves last committed state
- `T16`: Concurrent writer lock denial and stale revision CAS mismatch are both rejected safely

- [ ] **Step 2: Run full test suite, typecheck, and production build**

Run: `pnpm typecheck && pnpm test:run && pnpm build`
Expected: All unit, UI, and T01–T16 regression tests PASS; `vite build` succeeds with 0 errors.

- [ ] **Step 3: Perform real browser verification**

Run `pnpm dev` and verify in a real browser (Chrome/Chromium):
1. New Game -> Mine once (`5s`) -> verify `+1` Ore, `+10/+5` EXP, `1/2` Charges.
2. Start second mine -> reload mid-progress -> verify activity loads `Paused` at saved progress with no offline reward.
3. Open a second tab on the same origin -> verify Web Locks single-writer protection blocks concurrent writes cleanly.
4. Confirm IndexedDB `saves` store contains `current` and `backup` snapshots.

- [ ] **Step 4: Update `AGENTS.md` and `README.md` with verified P0 commands and structure**

Update `AGENTS.md` to reflect implemented P0 files, verified `pnpm` commands, and P0 completion status while keeping P1–P4 marked as Planned.

- [ ] **Step 5: Commit (when approved)**

Suggested message: `test(p0): add T01-T16 regression suite and finalize P0 delivery docs`
