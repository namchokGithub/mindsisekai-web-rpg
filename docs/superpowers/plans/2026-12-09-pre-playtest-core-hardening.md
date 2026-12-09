# MindsIsekai Pre-Playtest Core Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make saves safe for a multi-week playtest: bound action identity storage, detect and migrate content changes in saves, and stamp every committed domain event with an identity, persisted to a bounded local log that a playtester can export.

**Architecture:** One schema bump `v6 -> v7` carries all three changes. Action identity becomes "session ID registered once at start + `cycleIndex` in the activity state", with a bounded ring of recent session IDs for replay rejection. The save envelope gains `contentVersion`; `parseSaveEnvelope` applies registered content migrations, then validates every content reference in state. `executeTransaction` and `reconcileOffline` stamp events through one pure helper; storage writes those events in the **same IndexedDB transaction** as the state snapshot.

**Tech Stack:** Unchanged (TypeScript, Vitest, IndexedDB, fake-indexeddb). No new dependencies.

**Spec:** GDD Rev.04 p.18 (Event System: identity/sequence/revision/life/source action; Content Registry: validate IDs/references), p.19 (envelope `contentVersion`; action identity `sessionId + actionIndex`; state and cursor in one transaction). Gap analysis from 2026-12-09 (items 1–3).

## Global Constraints

- All `AGENTS.md` architecture rules apply: `src/core` stays pure; UI never writes state; pipeline `Validate -> Stage -> Check Invariants -> Durable Commit -> Publish`.
- `schemaVersion` becomes `7`; every literal `schemaVersion: 6` in `src/app/coordinator.ts` is replaced by `RULES.schemaVersion`.
- `RULES.recentActionIdLimit = 256`, `RULES.contentVersion = 1`, `RULES.eventLogLimit = 20000`.
- Existing saves v1–v6 must still load (fixtures `tests/migration/fixtures/v1..v6.json`).
- Corrupt, future-schema, future-content or unresolved-reference saves are rejected **without overwrite**, and the backup is tried, as today.
- Event log stays local. It is written only by the coordinator after a durable commit decision, inside the same storage transaction. Export is an explicit user action.
- Git: commit steps give the message to use **only when the user asks for a commit**.

## Plan Decisions (confirm during review)

| ID | Decision | Why |
| --- | --- | --- |
| H1 | Session IDs are registered at **start** (gather, craft, plant/harvest, encounter), not at completion. Repeat cycles register nothing. | The activity state (`actionId` + `cycleIndex`) already makes a cycle's completion single-shot in one transaction. The ring only has to reject replays of a start command. |
| H2 | The ring keeps the last `256` session IDs. A replay of an ID older than that is accepted as new. | IDs are coordinator UUIDs, never reused; replays come from immediate retries or double clicks. The limit is documented. |
| H3 | `ACTIVITY_COMPLETED.actionId` keeps the current text format (`<session>` for Once, `<session>:<cycleIndex>` for Repeat). | Event consumers and tests keep working. |
| H4 | `contentVersion` is an integer on the envelope. A content migration step is `{ from: number; to: number; apply(state: GameState): void }`. The registry starts empty at version `1`. | Renames during playtest can ship with a step instead of dropping saves. |
| H5 | Event metadata: `seq` (per save, monotonic, never reset by Rebirth), `revision` (post-commit), `lifeId`, `source` (command `type` or `'OFFLINE_RECONCILE'`). | GDD p.18 fields; `saveId + seq` is the event identity. |
| H6 | Coordinator-made `SYSTEM_NOTE` messages (backup recovery, new game) are not persisted to the log. | They are not committed domain events. |
| H7 | Log export format: JSON Lines, file `mindsisekai-events-<saveId>.jsonl`. | Easy to append, grep and load into a spreadsheet. |

## Review Focus

1. **v6 save in the middle of a Repeat session** (`activity.cycleIndex = 2`, old list holds `sess:0`, `sess:1`): after migration the next completion emits `sess:2` exactly once, and reload does not complete it again. *(Task 2)*
2. **Same START command dispatched twice** (double click while the first is still running or just completed): the second is rejected with `duplicate_action` and changes nothing. *(Task 2)*
3. **Save references an item ID removed from `content.ts`** with no content migration step: load reports the missing IDs, primary stays untouched, a valid backup is used if there is one. *(Task 3)*
4. **Storage commit fails** after a transaction that produced events: no event is written, the in-memory `nextEventSeq` is not advanced, and the next successful commit continues with the same `seq`. *(Task 5)*
5. **Rebirth and reload:** `seq` continues across both; `lifeId` on events changes only after the Rebirth commit. *(Task 4)*

---

## File Structure

```text
src/core/
  action-identity.ts   # NEW. registerSessionId(draft, id): ring buffer with duplicate rejection
  content-refs.ts      # NEW. validateStateContentRefs(state) + CONTENT_MIGRATIONS + applyContentMigrations
  events.ts            # NEW. EventMeta, CommittedEvent, stampEvents(draft, events, source)
  content.ts           # MODIFY. RULES: schemaVersion 7, contentVersion, recentActionIdLimit, eventLogLimit
  types.ts             # MODIFY. GameState v7, SaveEnvelope v7 (+contentVersion), GameStateV6/SaveEnvelopeV6
  migration.ts         # MODIFY. migrateV6ToV7, parseSaveEnvelope returns contentMigratedFrom
  initial-state.ts     # MODIFY. recentActionIds: [], nextEventSeq: 1
  invariants.ts        # MODIFY. ring bound/uniqueness, nextEventSeq ≥ 1
  gathering.ts, production.ts, farming.ts, combat.ts   # MODIFY. use registerSessionId; drop completedActionIds
  transaction.ts       # MODIFY. stamp events; TransactionResult.events: CommittedEvent[]
  reconciliation.ts    # MODIFY. stamp events with source 'OFFLINE_RECONCILE'
  save-io.ts           # MODIFY. migratedFrom type includes 6; contentVersion checks
src/adapters/storage.ts  # MODIFY. DB version 2 + 'events' store; commit(…, events); readEventLog()
src/app/coordinator.ts   # MODIFY. pass events to commit; durable commit on content migration; exportEventLog()
src/ui/components/SettingsPanel.tsx, src/ui/App.tsx  # MODIFY. "Export playtest log" button
tests/core/action-identity.test.ts, content-refs.test.ts, events.test.ts   # NEW
tests/migration/fixtures/v6.json   # NEW (generated before any type change)
tests/regression/hardening-regression.test.ts   # NEW H01–H10
```

---

### Task 1: Schema v7 Shape, v6 Fixture & Migration

**Files:**
- Create: `tests/migration/fixtures/v6.json`
- Modify: `src/core/content.ts`, `src/core/types.ts`, `src/core/initial-state.ts`, `src/core/invariants.ts`, `src/core/migration.ts`, `src/core/save-io.ts`, `src/app/coordinator.ts`, `src/adapters/storage.ts` (type only)
- Test: `tests/core/migration.test.ts`, `tests/core/foundation.test.ts`

**Interfaces:**
- Produces:
  - `GameState` (v7) = v6 fields, minus `completedActionIds`, plus `recentActionIds: string[]` and `nextEventSeq: number`; `schemaVersion: 7`
  - `SaveEnvelope` (v7) = `{ schemaVersion: 7; contentVersion: number; saveId; revision; savedAtMs; state }`
  - `GameStateV6`, `SaveEnvelopeV6`: the current v6 shapes, renamed, kept for migration
  - `migrateV6ToV7(env: SaveEnvelopeV6): SaveEnvelope`: `contentVersion: 1`, `nextEventSeq: 1`, `recentActionIds` = the last `256` **unique session IDs** from `completedActionIds` in original order (strip a trailing `:<digits>` cycle suffix, dedupe), everything else copied
  - `parseSaveEnvelope(raw): { envelope: SaveEnvelope; migratedFrom: 1 | 2 | 3 | 4 | 5 | 6 | null; contentMigratedFrom: number | null } | null` (`contentMigratedFrom` is always `null` until Task 3)

- [ ] **Step 1: Generate the v6 fixture with the current (v6) code**, before editing types: a short Vitest script run once (not committed as a test) that drives the coordinator through gather Repeat ×3 (one cycle in progress), one craft and one slime victory, then writes the committed envelope to `tests/migration/fixtures/v6.json`. Check that the file has `schemaVersion: 6` and a `completedActionIds` entry with a `:<n>` suffix.
- [ ] **Step 2: Write failing tests** in `tests/core/migration.test.ts`:

```ts
it('migrates the v6 fixture to v7 with bounded session ids', () => {
  const parsed = parseSaveEnvelope(loadFixture('v6.json'))!;
  expect(parsed.migratedFrom).toBe(6);
  expect(parsed.envelope.schemaVersion).toBe(7);
  expect(parsed.envelope.contentVersion).toBe(1);
  expect(parsed.envelope.state.nextEventSeq).toBe(1);
  expect(parsed.envelope.state.recentActionIds.some((id) => /:\d+$/.test(id))).toBe(false);
  expect('completedActionIds' in parsed.envelope.state).toBe(false);
});
it('keeps only the last 256 unique session ids', () => {
  const v6 = loadFixture('v6.json');
  v6.state.completedActionIds = Array.from({ length: 300 }, (_, i) => `s${i}:0`);
  expect(parseSaveEnvelope(v6)!.envelope.state.recentActionIds).toEqual(
    Array.from({ length: 256 }, (_, i) => `s${i + 44}`)
  );
});
it('every fixture v1..v6 reaches v7', () => { /* loop fixtures, expect schemaVersion 7 */ });
it('rejects schemaVersion 8', () => { expect(parseSaveEnvelope({ ...loadFixture('v6.json'), schemaVersion: 8 })).toBeNull(); });
```

Update `foundation.test.ts`: `state.recentActionIds` is `[]` and `state.nextEventSeq` is `1`.

- [ ] **Step 3: Run** `pnpm vitest run tests/core/migration.test.ts tests/core/foundation.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** the types, RULES, initial state, invariants (`recentActionIds`: unique non-empty strings, length ≤ `RULES.recentActionIdLimit`; `nextEventSeq` integer ≥ 1) and `migrateV6ToV7`. Chain v5 → v6 → v7 in `parseSaveEnvelope`. Replace the `schemaVersion: 6` literals in the coordinator with `RULES.schemaVersion` and add `contentVersion: RULES.contentVersion` where envelopes are built. In this task only, core modules that still use `completedActionIds` switch to a temporary `recentActionIds` push so the build stays green; Task 2 replaces that.
- [ ] **Step 5: Run** `pnpm test:run && pnpm typecheck`. Expected: PASS (full suite, because the schema change reaches every module).
- [ ] **Step 6: Commit** `feat(save): add schema v7 with content version and bounded action ids`

---

### Task 2: Bounded Action Identity

**Files:**
- Create: `src/core/action-identity.ts`
- Modify: `src/core/gathering.ts`, `src/core/production.ts`, `src/core/farming.ts`, `src/core/combat.ts`
- Test: `tests/core/action-identity.test.ts`, `tests/core/repeat.test.ts`, `tests/core/combat.test.ts`

**Interfaces:**
- Consumes: `reject` from `requirements.ts`, `RULES.recentActionIdLimit`
- Produces: `registerSessionId(draft: GameState, rawId: string): string`. It trims the ID, rejects an empty ID with `requirement_not_met`, rejects an ID that is in `recentActionIds` or equals `draft.activity.actionId` / `draft.encounter?.encounterId` with `duplicate_action`, appends it, drops the oldest entries over the limit, and returns the trimmed ID.

- [ ] **Step 1: Write failing tests**:
  - `registerSessionId rejects a duplicate and leaves the ring unchanged`
  - `ring drops the oldest id at 257 entries`
  - `repeat gathering 3 cycles registers one id and emits sess-oak:0..2 completions` (replaces the old `completedActionIds` assertion in `repeat.test.ts`)
  - `START_GATHERING replayed while running is rejected duplicate_action` (Review Focus 2)
  - `START_ENCOUNTER replayed after victory is rejected duplicate_action` (replaces `toContain('enc-1')` in `combat.test.ts`)
  - `migrated mid-repeat v6 save completes cycle 2 once; a second TICK does not complete it again` (Review Focus 1)
  - `1,000 repeat cycles keep recentActionIds length 1`
- [ ] **Step 2: Run** `pnpm vitest run tests/core/action-identity.test.ts tests/core/repeat.test.ts tests/core/combat.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Call `registerSessionId` at each start (gather, craft, plant/harvest, encounter). Remove every completion-time `includes`/`push` (`gathering.ts:92/164`, `production.ts:98/169`, `farming.ts:133/176`, `combat.ts:143`). The completion guard is the state itself: completion runs only for a `running` activity whose `elapsedMs ≥ durationMs`, and it resets or advances `cycleIndex` in the same draft.
- [ ] **Step 4: Run** `pnpm test:run`. Expected: PASS, including P0 `T13` unchanged.
- [ ] **Step 5: Commit** `refactor(core): bound action identity to session ids with cycle index`

---

### Task 3: Content Version & Reference Validation

**Files:**
- Create: `src/core/content-refs.ts`
- Modify: `src/core/migration.ts`, `src/core/save-io.ts`, `src/app/coordinator.ts`
- Test: `tests/core/content-refs.test.ts`, `tests/app/coordinator.test.ts`

**Interfaces:**
- Produces:
  - `ContentMigrationStep = { from: number; to: number; apply(state: GameState): void }`; `CONTENT_MIGRATIONS: readonly ContentMigrationStep[]` (empty)
  - `applyContentMigrations(state: GameState, fromVersion: number, steps = CONTENT_MIGRATIONS): void`. It applies steps in order from `fromVersion` to `RULES.contentVersion` and throws when a step is missing.
  - `validateStateContentRefs(state: GameState): string[]`. It returns `"<path>: <id>"` for every unknown ID in inventory, equipment, home storage, pending loot, `nodes` keys, activity `targetId`, encounter `enemyId`, dungeon, quests keys, area/world, origin, class, skill tree nodes, records, and queue entries.
  - `parseSaveEnvelope` order: schema migrations → `contentVersion > RULES.contentVersion` → `null` → content migrations (`contentMigratedFrom = old version` when it changed) → `validateStateContentRefs` non-empty → `null` → invariants
  - Coordinator `continueGame`: a durable commit happens when `migratedFrom !== null || contentMigratedFrom !== null` (same path as the schema migration commit today)

- [ ] **Step 1: Write failing tests**:
  - `validateStateContentRefs returns [] for a fresh game and for every migrated fixture`
  - `unknown item in bag slot 3 is reported as "inventory.slots[3]: ghost_item"`
  - `parseSaveEnvelope rejects a save with an unknown item and no content step` (Review Focus 3)
  - `a registered step renaming ghost_item -> iron_ore makes the same save load with contentMigratedFrom 0` (pass a test step list into `applyContentMigrations`; mark the fixture `contentVersion: 0`)
  - `contentVersion 2 (future) is rejected`
  - `coordinator: primary with an unknown item and a valid backup loads the backup, recoveredFromBackup true, primary bytes unchanged`
  - `import of a save with an unknown item returns ok:false with the missing ids in reason`
- [ ] **Step 2: Run** `pnpm vitest run tests/core/content-refs.test.ts tests/app/coordinator.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** To let a test step reach `parseSaveEnvelope`, add an optional second parameter `options?: { contentSteps?: readonly ContentMigrationStep[] }`. Production code never passes it.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(save): validate content references and support content migrations`

---

### Task 4: Event Identity Stamping

**Files:**
- Create: `src/core/events.ts`
- Modify: `src/core/transaction.ts`, `src/core/reconciliation.ts`, `src/core/types.ts` (`TransactionResult`), `src/app/coordinator.ts` (types only)
- Test: `tests/core/events.test.ts`

**Interfaces:**
- Produces:
  - `EventMeta = { seq: number; revision: number; lifeId: string; source: GameCommand['type'] | 'OFFLINE_RECONCILE' }`
  - `CommittedEvent = DomainEvent & EventMeta`
  - `stampEvents(draft: GameState, events: DomainEvent[], source: EventMeta['source']): CommittedEvent[]`. It is called **after** `draft.revision` is incremented and **after** the handler (so a Rebirth command stamps with the new `lifeId`). It assigns `draft.nextEventSeq++` to each event in order.
  - `TransactionResult.events: CommittedEvent[]`; `reconcileOffline(...)` returns `CommittedEvent[]`

- [ ] **Step 1: Write failing tests**:
  - `three events from one TICK get consecutive seq and the same revision`
  - `rejected command returns no events and nextEventSeq is unchanged` (the draft is discarded)
  - `seq continues across two transactions and across parse/reload of the envelope`
  - `CONFIRM_REBIRTH events carry the new lifeId; seq does not reset` (Review Focus 5)
  - `offline reconciliation events use source OFFLINE_RECONCILE`
- [ ] **Step 2: Run** `pnpm vitest run tests/core/events.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Invariants already cover `nextEventSeq ≥ 1` from Task 1.
- [ ] **Step 4: Run** `pnpm test:run && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): stamp committed events with seq, revision, life and source`

---

### Task 5: Persisted Event Log & Playtest Export

**Files:**
- Modify: `src/adapters/storage.ts`, `src/app/coordinator.ts`, `src/ui/components/SettingsPanel.tsx`, `src/ui/App.tsx`
- Test: `tests/adapters/persistence.test.ts`, `tests/app/coordinator.test.ts`, `tests/ui/app.test.tsx` (intent only)

**Interfaces:**
- Consumes: `CommittedEvent`, `downloadJsonFile` from `src/adapters/file-io.ts`
- Produces:
  - `StorageAdapter.commit(envelope: SaveEnvelope, expectedRevision: number | null, events?: readonly CommittedEvent[]): Promise<void>`. In the same IndexedDB `readwrite` transaction as the snapshot, it puts each event into store `events` (key `seq`), then deletes keys `< lastSeq - RULES.eventLogLimit + 1`.
  - `StorageAdapter.readEventLog(): Promise<CommittedEvent[]>` (ascending `seq`)
  - IndexedDB: `indexedDB.open(dbName, 2)`; `onupgradeneeded` creates `saves` if missing and `events` if missing. The DB name is unchanged.
  - `InMemoryStorageAdapter`: same contract; `failNextCommit` drops events too
  - Coordinator: every `storage.commit` passes the result's `CommittedEvent[]`; `exportEventLog(): Promise<string>` returns JSON Lines
  - Settings: an "Export playtest log" button that downloads `mindsisekai-events-<saveId>.jsonl`

- [ ] **Step 1: Write failing tests**:
  - `events are readable after commit in seq order`
  - `CAS conflict or failed commit writes no events; next successful commit continues at the same seq` (Review Focus 4)
  - `log keeps the last eventLogLimit entries` (inject a small limit through the adapter constructor option `eventLogLimit`, default `RULES.eventLogLimit`)
  - `existing DB version 1 with a v6 save opens as version 2 and the save still loads` (fake-indexeddb: create v1 DB first)
  - `coordinator.exportEventLog returns one JSON object per line`
  - UI: `Export playtest log button calls exportEventLog`
- [ ] **Step 2: Run** `pnpm vitest run tests/adapters tests/app tests/ui`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(save): persist committed event log and add playtest export`

---

### Task 6: Hardening Regression, Browser Check & Docs

**Files:**
- Create: `tests/regression/hardening-regression.test.ts`
- Modify: `AGENTS.md` (persistence/event notes, Project Structure), `README.md` (how to export the playtest log)

- [ ] **Step 1: Write the suite** (through the coordinator with `InMemoryStorageAdapter`):
  - H01 New game is v7, `contentVersion 1`, empty ring, `nextEventSeq 1`
  - H02 Every fixture v1–v6 loads, commits as v7, and reloads without migration
  - H03 4 hours of Repeat woodcutting (manual clock) keeps `recentActionIds.length ≤ 256` and the envelope JSON size within 10% of the start size
  - H04 Double START rejected; state and seq unchanged
  - H05 Mid-repeat v6 migration completes the in-progress cycle once
  - H06 Unknown content ID → backup used, primary untouched
  - H07 Event `seq` is gap-free across 50 commands, a reload and a Rebirth
  - H08 Failed commit writes no events
  - H09 Offline reconciliation events persisted with `OFFLINE_RECONCILE`
  - H10 Exported JSONL line count equals `readEventLog().length`
- [ ] **Step 2: Run** `pnpm test:run && pnpm typecheck && pnpm build`. Expected: all PASS (P0–P4 suites included).
- [ ] **Step 3: Manual browser check** with `pnpm dev` (record browser/version and result in the completion summary):
  - Load an existing v6 save from the current build → migrated, no reward change.
  - Run Repeat for 10 minutes → ring stays bounded (DevTools IndexedDB).
  - Export the playtest log → the file opens and `seq` increases by 1 per line.
  - Second tab → `lock_denied`.
- [ ] **Step 4: Update** `AGENTS.md` and `README.md`.
- [ ] **Step 5: Commit** `test(save): add pre-playtest hardening regression H01-H10`
