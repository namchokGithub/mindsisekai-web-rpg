# MindsIsekai P1 Vertical Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the P0 mining prototype into a playable `Mining/Woodcutting -> Smelting/Crafting -> Equip Tools/Weapon -> Timed 1v1 Combat (Basic Attack/Slash/Guard) -> Loot/Pending Loot` loop, with shared modifiers, persisted RNG and a deterministic `v1 -> v2` save migration.

**Architecture:** Same 4 layers as P0. The core gains a Content Registry (`content.ts`), shared engines (gathering, production, combat, rewards, modifiers, RNG, requirements) behind one command router (`dispatch.ts`) that keeps the existing `executeTransaction` pipeline. Storage parses every envelope through a pure `parseSaveEnvelope` that migrates v1 to v2; the coordinator durably commits a migrated save before publishing it.

**Tech Stack:** TypeScript strict, React 19, Vite, Vitest, IndexedDB, Web Locks. No new dependencies (`mulberry32` is ~10 lines).

**Spec:** `docs/spec/p1-vertical-slice-decisions.md` (Confirmed P1 decisions, authoritative values) + `docs/spec/MindsIsekai_Web_RPG_Prototype_GDD.pdf` Rev.04 (pages 5–9, 15, 17–19).

**Prerequisite:** P0 closure (Roadmap `2026-12-08-v1-roadmap.md`, Phase 0 gate) — the current uncommitted P0 working tree is committed by the user and real-browser checks are recorded.

## Global Constraints

- All P0 Global Constraints still apply (headless core, UI boundary, transaction pipeline, elapsed time, CAS/backup, foreground only).
- Inventory: `8` slots; material stack limit `20`; one equipment instance per slot.
- Equipment slots: `weapon`, `pickaxe`, `axe`. Equipped items do not occupy bag slots. Equip/Unequip/Swap rejected while an activity is `running`/`paused` or an encounter exists.
- Nodes: `starter_ore_vein` (Mining, `5,000 ms`, `1 iron_ore`, `+10`/`+5`, `2` charges, `10,000 ms` respawn); `starter_oak_tree` (Woodcutting, `4,000 ms`, `1 oak_wood`, `+10`/`+5`, `3` charges, `10,000 ms`).
- Recipes (consume on completion): `smelt_iron_ingot` (Smithing, `2 iron_ore -> 1 iron_ingot`, `3,000 ms`, `+8`/`+6`); `craft_iron_pickaxe`, `craft_iron_axe` (Smithing), `craft_iron_sword` (Crafting): each `2 iron_ingot + 1 oak_wood -> 1 item`, `4,000 ms`, `+12`/`+10`.
- Item modifiers: `iron_pickaxe` `+25%` Mining speed; `iron_axe` `+25%` Woodcutting speed; `iron_sword` `+6` flat Attack.
- Enemies: `green_slime` (HP `30`, ATK `6`, ARM `2`, interval `2,200 ms`; guaranteed `1 slime_gel`; independent `35%` `1 iron_ore`; `+20` Char / `+10` Combat EXP). `cave_beetle` (HP `65`, ATK `11`, ARM `6`, interval `2,000 ms`, `shell_bash` `1.4x` CD `6,000 ms`; guaranteed `2 iron_ore`; weighted 1 draw `70` `slime_gel` / `30` `iron_ingot`; `+40` / `+20`).
- Player skills: `basic_attack` `1,500 ms` CD `0` `1.0x`; `slash` `1,800 ms` CD `5,000 ms` `1.6x`; `guard` `800 ms` CD `6,000 ms` applies `guarded` (`-40%` incoming, `4,000 ms`, refresh not stack).
- Tie-break at equal timestamp: `Player-first`. Cooldowns start on successful completion; cancelled actions give no effect and start no cooldown (GDD p.5).
- Retreat: immediate, keep committed HP, no victory loot/EXP, clear encounter statuses, cancel pending actions, **keep skill cooldowns**.
- Defeat: no permadeath; end encounter, no rewards, clear statuses, `currentHp = max(1, floor(maxHp * 0.5))`.
- Pending Loot: max `1` bundle per Life, max `4` entries; Claim All / Claim Item atomic when it fits; Discard needs UI confirmation; non-empty bundle blocks Gathering/Production/Combat start with `pending_loot_unclaimed`; reload restores the same bundle (no reroll).
- RNG: `mulberry32`, persisted `{ algorithm: 'mulberry32', version: 1, state: uint32 }`; draws staged in the transaction; failed transactions never advance persisted RNG.
- EXP: Character `L1=50`, `L2=75`, then `round(50 × L^1.5)`; Proficiency (`mining`, `woodcutting`, `smithing`, `crafting`, `combat`) `L1=25`, then `round(25 × L^1.5)`; cap `Lv 10`.
- Stats: `maxHp = 50 + (L-1)×10`, `attack = 8 + (L-1)×2`, `armor = 2 + (L-1)×1`. `currentHp` clamps to `maxHp` and never auto-heals on equip/unequip/reload/level-up.
- Armor: `EffectiveArmor = max(0, Armor)` (pen = 0); `Reduction = clamp(EA / (EA + 20), 0, 0.75)`; minimum damage `1`.
- Duration: `max(500, round(baseDuration / effectiveSpeed))`, snapshotted at action start.
- Save: `schemaVersion 1 -> 2`, deterministic migration (Task 5).
- Git: per `AGENTS.md`, commit steps are the message to use **only when the user asks for a commit**.

## Plan Decisions (not fixed by the spec — confirm during review)

| ID | Decision | Why |
| --- | --- | --- |
| A1 | Damage rounding: `floor(raw × (1 − Reduction) × incomingMultiplier + 1e-9)`, then `max(1, …)`. | Spec gives no rounding; epsilon avoids `15.4 × 20/22 = 13.999…`. |
| A2 | All 3 player skills are learned at character creation and after migration. | P1 has no unlock source; Skill Tree is P3. |
| A3 | Enemy special skill is available at encounter start (enemy cooldowns start at `0`); enemy picks `shell_bash` when ready, else basic attack; each enemy action lasts `attackIntervalMs`. | Spec gives CD but not initial state or duration. |
| A4 | Same-timestamp order: player action → status expiry → enemy action. `guarded` covers `[t, t+4000)`. | Extends player-first to statuses. |
| A5 | Victory drops go to the bag only if **all** fit; otherwise the whole drop becomes the bundle. | Atomic and simple; spec allows either. |
| A6 | Equipment instance IDs: `eq-<nextInstanceSeq>` from state, no RNG. | Stable across reload without RNG draws. |
| A7 | Migration RNG seed: FNV-1a 32-bit of `saveId`; new game seed from coordinator (`crypto.getRandomValues`). | Migration must be deterministic. |
| A8 | No out-of-combat HP regeneration in P1. Only defeat recovery restores HP. | Spec has no healing source before Cooking (P3). Flag to design if playtest shows a stuck loop. |
| A9 | P0 commands `START_MINING/PAUSE_MINING/RESUME_MINING/STOP_MINING` stay as aliases; events are renamed to `ACTIVITY_*`. | Commands are the public intent API; events are not persisted. |

## Review Focus

1. **Recipe output does not fit after consuming inputs** (bag full of other stacks, crafting a pickaxe): completion must stop with `inventory_full`, keep all inputs, give no EXP. *(Task 6)*
2. **Discarding a recipe input while crafting is running**: completion re-validates and stops with `missing_inputs`, nothing consumed. *(Task 6)*
3. **Huge single TICK during combat** (`deltaMs = 60,000`, player idle): enemy attacks resolve one by one in time order and defeat triggers once; no victory rewards; HP recovers to 50%. *(Task 9)*
4. **Retreat then immediate re-entry**: `slash` cooldown remaining is unchanged; `guarded` is gone. *(Task 10)*
5. **Save with unknown `schemaVersion: 3` or a corrupt v1 primary with valid v1 backup**: v3 is rejected without overwrite; backup v1 migrates and is committed as v2. *(Task 5)*

---

## File Structure

```text
src/core/
  content.ts        # NEW. Immutable P1 Content Registry + RULES + validateContent (replaces definitions.ts)
  rng.ts            # NEW. mulberry32 RngState, nextFloat, seedFromString
  modifiers.ts      # NEW. Character base stats, equipment modifiers, effective speed, action duration
  combat-math.ts    # NEW. Armor reduction + damage resolver (pure numbers)
  requirements.ts   # NEW. Start guards returning reason codes (pending loot, busy, capacity, inputs)
  progression.ts    # MODIFY. Threshold tables for P1 curves, Lv 10 cap
  types.ts          # MODIFY. GameState v2, commands, events, stop reasons
  initial-state.ts  # MODIFY. v2 initial state (rngSeed input)
  invariants.ts     # MODIFY. v2 invariants (ownership uniqueness, HP bounds, bundle bound)
  inventory.ts      # MODIFY. 8×20 stacks + equipment instances, capacity simulation for multi-item deltas
  activity.ts       # NEW. Shared Start/Pause/Resume/Stop lifecycle for gather/craft
  gathering.ts      # NEW (from mining.ts). Shared Gathering Engine for any node
  production.ts     # NEW. Shared Recipe Engine
  equipment.ts      # NEW. Equip/Unequip/Swap
  rewards.ts        # NEW. Reward table resolver + Pending Loot claim/discard
  combat.ts         # NEW. Encounter lifecycle + timeline simulation
  migration.ts      # NEW. parseSaveEnvelope + migrateV1ToV2
  dispatch.ts       # NEW. dispatchGameCommand router (moved out of mining.ts)
  definitions.ts    # DELETE (after Task 4)
  mining.ts         # DELETE (after Task 4)
src/adapters/storage.ts     # MODIFY. Validate/migrate via parseSaveEnvelope; LoadResult.migratedFrom
src/app/coordinator.ts      # MODIFY. Generic action IDs, encounter lifecycle pause, migration commit, RNG seed
src/ui/components/
  GatheringPanel.tsx        # RENAME from MiningPanel.tsx; node list
  CraftingPanel.tsx         # NEW
  EquipmentPanel.tsx        # NEW
  CombatPanel.tsx           # NEW
  PendingLootPanel.tsx      # NEW
  CharacterPanel.tsx, InventoryPanel.tsx, EventLogPanel.tsx, App.tsx  # MODIFY
tests/core/  content, rng, modifiers, gathering (from mining), production, equipment, rewards, combat, migration
tests/regression/p1-regression.test.ts   # NEW V01–V20
```

---

### Task 1: Content Registry, Validator & P1 Progression Curves

**Files:**
- Create: `src/core/content.ts`
- Modify: `src/core/progression.ts`
- Test: `tests/core/content.test.ts`

**Interfaces:**
- Consumes: `applyExpGain(track, amount, thresholds)` (unchanged signature, P0)
- Produces:
  - Types: `ItemId`, `NodeId`, `RecipeId`, `EnemyId`, `CombatSkillId = 'basic_attack' | 'slash' | 'guard'`, `EquipSlot = 'weapon' | 'pickaxe' | 'axe'`, `SkillTrack = 'mining' | 'woodcutting' | 'smithing' | 'crafting' | 'combat'`, `ModifierStat = 'attack' | 'armor' | 'maxHp' | 'miningSpeed' | 'woodcuttingSpeed'`, `ModifierDef = { stat: ModifierStat; kind: 'flat' | 'additiveRate'; value: number }`
  - `ItemDef = { id; name; kind: 'material' | 'equipment'; equipSlot?: EquipSlot; modifiers?: ModifierDef[] }`
  - `NodeDef = { id; name; skill: 'mining' | 'woodcutting'; speedStat: ModifierStat; baseDurationMs; output: { itemId; quantity }; characterExp; skillExp; maxCharges; respawnMs }`
  - `RecipeDef = { id; name; skill: 'smithing' | 'crafting'; inputs: Array<{ itemId; quantity }>; output: { itemId; quantity }; baseDurationMs; characterExp; skillExp }`
  - `RewardTable = { guaranteed: ItemQty[]; independent: Array<ItemQty & { chance: number }>; weighted: Array<{ draws: number; entries: Array<ItemQty & { weight: number }> }> }`
  - `EnemyDef = { id; name; maxHp; attack; armor; attackIntervalMs; special: { id: 'shell_bash'; coefficient: number; cooldownMs: number } | null; rewards: RewardTable; characterExp; combatExp }`
  - `CombatSkillDef = { id: CombatSkillId; durationMs; cooldownMs; coefficient: number; appliesGuarded: boolean }`
  - `CONTENT` (deep-frozen `{ items, nodes, recipes, enemies, combatSkills }` keyed by id), `RULES` (deep-frozen: `inventorySlotCount: 8`, `materialStackLimit: 20`, `minActionDurationMs: 500`, `armorK: 20`, `armorReductionCap: 0.75`, `minDamage: 1`, `guardedIncomingMultiplier: 0.6`, `guardedDurationMs: 4000`, `pendingLootMaxEntries: 4`, `pendingLootMaxBundles: 1`, `defeatRecoverRatio: 0.5`, `nodeChargeCost: 1`, `originId: 'wanderer'`)
  - `validateContent(content: typeof CONTENT): string[]` — empty array when valid
  - `CHARACTER_THRESHOLDS: readonly number[]` (9 entries), `PROFICIENCY_THRESHOLDS: readonly number[]` (9 entries), `buildThresholds(base: number, overrides: readonly number[], cap: number): readonly number[]`

- [ ] **Step 1: Write failing tests** in `tests/core/content.test.ts`

```ts
it('builds P1 EXP curves with P0 prefix preserved and Lv 10 cap', () => {
  expect(CHARACTER_THRESHOLDS).toEqual([50, 75, 260, 400, 559, 735, 926, 1131, 1350]);
  expect(PROFICIENCY_THRESHOLDS).toEqual([25, 71, 130, 200, 280, 367, 463, 566, 675]);
});
it('ships the confirmed fixture values', () => {
  expect(CONTENT.nodes.starter_oak_tree).toMatchObject({ baseDurationMs: 4000, maxCharges: 3, respawnMs: 10000 });
  expect(CONTENT.recipes.smelt_iron_ingot.inputs).toEqual([{ itemId: 'iron_ore', quantity: 2 }]);
  expect(CONTENT.enemies.cave_beetle.special).toEqual({ id: 'shell_bash', coefficient: 1.4, cooldownMs: 6000 });
  expect(CONTENT.combatSkills.guard).toMatchObject({ durationMs: 800, cooldownMs: 6000, appliesGuarded: true });
  expect(RULES.inventorySlotCount).toBe(8);
  expect(Object.isFrozen(CONTENT.enemies.green_slime.rewards)).toBe(true);
});
it('validateContent accepts CONTENT and reports broken references, bad quantities, bad chances', () => {
  expect(validateContent(CONTENT)).toEqual([]);
  const broken = structuredClone(CONTENT) as any;
  broken.recipes.smelt_iron_ingot.inputs[0].itemId = 'missing_item';
  broken.enemies.green_slime.rewards.independent[0].chance = 1.5;
  broken.nodes.starter_ore_vein.output.quantity = 0;
  expect(validateContent(broken)).toHaveLength(3);
});
```

- [ ] **Step 2: Run** `pnpm vitest run tests/core/content.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `content.ts` with values from Global Constraints and `buildThresholds` in `progression.ts` (`overrides` first, then `Math.round(base * L ** 1.5)` for `L = overrides.length + 1 … cap - 1`). `validateContent` checks: id key matches `def.id`, every `itemId` reference exists, quantities/durations/charges positive integers, `0 < chance ≤ 1`, weights positive, equipment items have `equipSlot`, reward table max output ≤ `pendingLootMaxEntries` entries.
- [ ] **Step 4: Run** the test — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): add P1 content registry, validator and EXP curves`

---

### Task 2: Random Engine (mulberry32)

**Files:**
- Create: `src/core/rng.ts`
- Test: `tests/core/rng.test.ts`

**Interfaces:**
- Produces: `RngState = { algorithm: 'mulberry32'; version: 1; state: number }`, `createRngState(seed: number): RngState`, `nextFloat(rng: RngState): number` (mutates `rng.state` on the draft, returns `[0, 1)`), `seedFromString(text: string): number` (FNV-1a 32-bit, unsigned)

- [ ] **Step 1: Write failing tests**: `same seed yields identical 1,000-draw sequence`; `values are in [0, 1)`; `state is uint32 after every draw`; `independent 35% check over 20,000 draws lands within 0.33–0.37`; `seedFromString('save-a') is stable and differs from 'save-b'`; `structuredClone of a draft then draws does not touch the original RngState` (pins "failed transaction never advances persisted RNG").
- [ ] **Step 2: Run** `pnpm vitest run tests/core/rng.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** with the exact algorithm:

```ts
export function nextFloat(rng: RngState): number {
  const next = (rng.state + 0x6d2b79f5) >>> 0;
  rng.state = next;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
```

- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): add persisted mulberry32 random engine`

---

### Task 3: Modifier Engine, Character Stats, Duration & Damage Math

**Files:**
- Create: `src/core/modifiers.ts`, `src/core/combat-math.ts`
- Test: `tests/core/modifiers.test.ts`

**Interfaces:**
- Consumes: `CONTENT`, `RULES`, `ModifierDef`
- Produces:
  - `CharacterStats = { maxHp; attack; armor; miningSpeed; woodcuttingSpeed }`
  - `computeCharacterStats(level: number, equippedItemIds: ItemId[]): CharacterStats` — base growth, then `(base + sumFlat) × (1 + sumAdditiveRate)`; speeds base `1.0`
  - `computeActionDurationMs(baseDurationMs: number, effectiveSpeed: number): number` — `max(RULES.minActionDurationMs, Math.round(base / speed))`; throws on `speed ≤ 0`
  - `armorReduction(armor: number): number`
  - `computeDamage(input: { attack: number; coefficient: number; targetArmor: number; incomingMultiplier: number }): number` — rule A1

- [ ] **Step 1: Write failing tests**:

```ts
expect(computeCharacterStats(1, [])).toEqual({ maxHp: 50, attack: 8, armor: 2, miningSpeed: 1, woodcuttingSpeed: 1 });
expect(computeCharacterStats(3, ['iron_sword']).attack).toBe(18);
expect(computeActionDurationMs(5000, computeCharacterStats(1, ['iron_pickaxe']).miningSpeed)).toBe(4000);
expect(computeActionDurationMs(4000, 1.25)).toBe(3200);
expect(computeActionDurationMs(600, 2)).toBe(500);
expect(armorReduction(1000)).toBe(0.75);
expect(computeDamage({ attack: 8, coefficient: 1, targetArmor: 2, incomingMultiplier: 1 })).toBe(7);
expect(computeDamage({ attack: 14, coefficient: 1.6, targetArmor: 2, incomingMultiplier: 1 })).toBe(20);
expect(computeDamage({ attack: 11, coefficient: 1.4, targetArmor: 2, incomingMultiplier: 1 })).toBe(14);
expect(computeDamage({ attack: 6, coefficient: 1, targetArmor: 2, incomingMultiplier: 0.6 })).toBe(3);
expect(computeDamage({ attack: 1, coefficient: 1, targetArmor: 1000, incomingMultiplier: 0.6 })).toBe(1);
```

- [ ] **Step 2: Run** `pnpm vitest run tests/core/modifiers.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** both files (no state access; pure numbers).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): add modifier engine, stats, duration and damage math`

---

### Task 4: State v2, Inventory v2, Shared Activity + Gathering Engine & Router

The largest structural task: switch the core to schema v2 while keeping every P0 behavior. P0 tests are re-baselined only where P1 decisions supersede P0 values.

**Files:**
- Modify: `src/core/types.ts`, `src/core/initial-state.ts`, `src/core/invariants.ts`, `src/core/inventory.ts`, `src/core/transaction.ts` (type import only)
- Create: `src/core/requirements.ts`, `src/core/activity.ts`, `src/core/gathering.ts`, `src/core/dispatch.ts`
- Delete: `src/core/mining.ts`, `src/core/definitions.ts`
- Modify: `src/app/coordinator.ts`, `src/adapters/storage.ts`, UI imports (compile only; behavior in later tasks)
- Rename/Modify tests: `tests/core/mining.test.ts` → `tests/core/gathering.test.ts`; `tests/core/foundation.test.ts`, `tests/core/transaction.test.ts`, `tests/app/coordinator.test.ts`, `tests/regression/p0-regression.test.ts`, `tests/ui/app.test.tsx`

**Interfaces:**
- Consumes: Tasks 1–3
- Produces (`types.ts`):
  - `ExpTrack = { level: number; exp: number }`
  - `StackItem = { kind: 'stack'; itemId: ItemId; quantity: number }`, `EquipmentInstance = { kind: 'equipment'; itemId: ItemId; instanceId: string }`, `InventoryItem = StackItem | EquipmentInstance`
  - `NodeState = { charges: number; respawnRemainingMs: number }`
  - `ActivityKind = 'gather' | 'craft'`; `ActivitySessionState = { status: 'idle' | 'running' | 'paused'; kind: ActivityKind | null; targetId: NodeId | RecipeId | null; actionId: string | null; elapsedMs: number; durationMs: number; lastStopReason: StopReason | null }`
  - `StopReason = 'completed' | 'user_stopped' | 'inventory_full' | 'node_depleted' | 'lifecycle_paused' | 'missing_inputs' | 'pending_loot_unclaimed'`
  - `GameState = { schemaVersion: 2; saveId; revision; createdAtMs; lastUpdatedAtMs; character: { name; originId; level; exp; currentHp }; skills: Record<SkillTrack, ExpTrack>; inventory: { slots: Array<InventoryItem | null> }; equipment: Record<EquipSlot, EquipmentInstance | null>; nodes: Record<NodeId, NodeState>; activity: ActivitySessionState; encounter: EncounterState | null; cooldowns: Record<CombatSkillId, number>; pendingLoot: PendingLootBundle | null; rng: RngState; nextInstanceSeq: number; completedActionIds: string[] }`
  - `EncounterState` and `PendingLootBundle` declared here, used from Task 8/9 (see their Interfaces)
  - `SaveEnvelope = { schemaVersion: 2; saveId; revision; savedAtMs; state: GameState }`; `SaveEnvelopeV1` = the current P0 shapes renamed (`GameStateV1`), kept only for migration
  - `GameCommand` (A9 aliases included): `START_GATHERING { nodeId; actionId }`, `START_CRAFT { recipeId; actionId }`, `PAUSE_ACTIVITY { reason? }`, `RESUME_ACTIVITY`, `STOP_ACTIVITY`, `DISCARD_ITEM { slotIndex; quantity }`, `EQUIP_ITEM { slotIndex }`, `UNEQUIP_ITEM { equipSlot }`, `START_ENCOUNTER { enemyId; encounterId }`, `USE_COMBAT_SKILL { skillId }`, `PAUSE_ENCOUNTER { reason? }`, `RESUME_ENCOUNTER`, `RETREAT`, `CLAIM_PENDING_LOOT { entryId?: string }`, `DISCARD_PENDING_LOOT`, `TICK { deltaMs }`, plus `START_MINING { actionId }`, `PAUSE_MINING`, `RESUME_MINING`, `STOP_MINING`
  - `DomainEvent`: `ACTIVITY_STARTED { kind; targetId; actionId; durationMs }`, `ACTIVITY_PAUSED { actionId; reason }`, `ACTIVITY_RESUMED`, `ACTIVITY_STOPPED { actionId; reason: StopReason }`, `ACTIVITY_COMPLETED { kind; targetId; actionId; itemsGained: ItemQty[]; itemsConsumed: ItemQty[]; characterExp; skill: SkillTrack; skillExp }`, `LEVEL_UP { track: 'character' | SkillTrack; newLevel }`, `ITEM_DISCARDED`, `NODE_RESPAWNED { nodeId; charges }`, `ITEM_EQUIPPED { equipSlot; instanceId }`, `ITEM_UNEQUIPPED { equipSlot; instanceId }`, `ENCOUNTER_STARTED { encounterId; enemyId }`, `COMBAT_ACTION_RESOLVED { actor: 'player' | 'enemy'; skillId: string; damage: number; targetHpAfter: number }`, `STATUS_CHANGED { status: 'guarded'; active: boolean }`, `ENCOUNTER_ENDED { encounterId; outcome: 'victory' | 'defeat' | 'retreat'; characterExp; combatExp; itemsGained: ItemQty[]; pendingLootCreated: boolean }`, `PENDING_LOOT_CLAIMED { entryIds: string[] }`, `PENDING_LOOT_DISCARDED { entryIds: string[] }`, `SYSTEM_NOTE` — every event keeps `timestampMs`
- Produces (functions):
  - `createInitialGameState(input: { characterName; saveId; nowMs; rngSeed: number }): GameState` — HP `50`, all tracks `{1,0}`, all nodes full, cooldowns `0`, `nextInstanceSeq: 1`
  - `inventory.ts`: `canApplyItemDelta(inv, remove: ItemQty[], add: Array<ItemQty | EquipmentInstance>): boolean` (simulates on a clone), `applyItemDelta(inv, remove, add): void` (throws `inventory_full:` / `missing_inputs:`), `countItem(inv, itemId): number`, `discardItemFromInventory` (unchanged contract; rejects equipment quantity ≠ 1)
  - `requirements.ts`: `RejectionCode = 'busy' | 'pending_loot_unclaimed' | 'inventory_full' | 'node_depleted' | 'missing_inputs' | 'unknown_target' | 'duplicate_action' | 'invalid_slot' | 'requirement_not_met'`; `reject(code: RejectionCode, message: string): never` (throws `Error('<code>: <message>')`, the P0 convention); `assertCanStartRewardActivity(state: GameState): void` (rejects `busy` when activity ≠ idle or encounter ≠ null, `pending_loot_unclaimed` when bundle non-empty)
  - `activity.ts`: `pauseActivity`, `resumeActivity`, `stopActivity` (shared; resume re-validates through a per-kind `revalidate` callback), `tickActivity(draft, deltaMs, nowMs): DomainEvent[]` (routes to gathering/production completion)
  - `gathering.ts`: `startGathering(draft, nodeId, actionId, nowMs)`, `completeGathering(draft, nowMs)`, `tickNodeRespawns(draft, deltaMs, nowMs)` (all nodes)
  - `dispatch.ts`: `dispatchGameCommand(state, command, nowMs): TransactionResult` — order inside `TICK`: node respawns → encounter (Task 9) → activity

- [ ] **Step 1: Write failing tests** in `tests/core/gathering.test.ts` (port P0 mining tests, then add):

```ts
it('woodcutting completes at 4,000 ms on the shared engine', ...) // +1 oak_wood, +10 char, +5 woodcutting, oak charges 3 -> 2
it('snapshots duration at start: equipping is blocked mid-action, so a pickaxe equipped before start gives 4,000 ms', ...)
it('rejects START_GATHERING with pending_loot_unclaimed when a bundle exists', ...)
it('rejects START_GATHERING with busy while another activity is paused', ...)
it('stacks oak_wood to 20 per slot across 8 slots', ...)
it('equipment instance occupies a full slot and never stacks', ...)
it('START_MINING alias behaves exactly like START_GATHERING starter_ore_vein', ...)
```

Re-baseline in P0 suites (values superseded by P1 decisions, no assertions removed): T01 slot count `2 -> 8`; T09 capacity `20 -> 160`; T10 full-inventory fixture `8×20`; level-cap tests use `CHARACTER_THRESHOLDS`/`PROFICIENCY_THRESHOLDS`; `MINING_*` event names → `ACTIVITY_*`.

- [ ] **Step 2: Run** `pnpm vitest run tests/core` — Expected: FAIL (types/modules missing).
- [ ] **Step 3: Implement** types, initial state, invariants, inventory, requirements, activity, gathering, dispatch; delete `mining.ts`/`definitions.ts`; fix imports in coordinator/storage/UI. Invariants add: every `instanceId` unique across bag + equipment + pending loot; equipment slot holds item whose `equipSlot` matches; `1 ≤ currentHp ≤ maxHp` out of combat, `0 ≤ currentHp` in combat; `pendingLoot.entries.length ≤ 4`; `activity.durationMs ≥ 500` when not idle; at most one of {activity non-idle, encounter} set; `rng.state` uint32. Storage `isValidEnvelope` temporarily accepts `schemaVersion: 2` only (Task 5 adds v1).
- [ ] **Step 4: Run** `pnpm test:run && pnpm typecheck` — Expected: all PASS (full suite: widespread change).
- [ ] **Step 5: Commit** `refactor(core): move to schema v2 state with shared gathering engine`

---

### Task 5: Save Migration v1 → v2

**Files:**
- Create: `src/core/migration.ts`
- Modify: `src/adapters/storage.ts`, `src/app/coordinator.ts`
- Test: `tests/core/migration.test.ts`, `tests/adapters/persistence.test.ts`, `tests/app/coordinator.test.ts`

**Interfaces:**
- Consumes: `GameStateV1`, `SaveEnvelopeV1`, `createInitialGameState`, `seedFromString`, `computeCharacterStats`, `assertStateInvariants`
- Produces:
  - `migrateV1ToV2(env: SaveEnvelopeV1): SaveEnvelope` — keeps `saveId`, `revision`, `savedAtMs`, name, origin, character level/exp, mining level/exp, ore slots (positions 0–1 → `kind: 'stack'`, rest `null`), `starter_ore_vein` charges/respawn, `completedActionIds`; a `running`/`paused` P0 activity becomes `paused` `gather` on `starter_ore_vein` with same `actionId`/`elapsedMs`, `durationMs: 5000`; initializes other tracks `{1,0}`, oak tree full, equipment null, encounter null, cooldowns 0, `pendingLoot: null`, `rng: createRngState(seedFromString(saveId))`, `nextInstanceSeq: 1`, `currentHp = maxHp(level)`
  - `parseSaveEnvelope(raw: unknown): { envelope: SaveEnvelope; migratedFrom: 1 | null } | null` — v1 → validate v1 shape then migrate; v2 → `assertStateInvariants`; any other version → `null`
  - `LoadResult` ok variant gains `migratedFrom: 1 | null`
  - Coordinator `continueGame()`: if `migratedFrom === 1`, commit the v2 envelope at `revision + 1` with `expectedRevision = v1 revision` **before** publishing; commit failure → `storage_error`, nothing published

- [ ] **Step 1: Write failing tests**: `migrates a mid-progress P0 save to paused gather with exact elapsedMs`; `migration is deterministic (two runs deep-equal, same rng.state)`; `P0 capped character L3 keeps level and gets currentHp 70`; `rejects schemaVersion 3 and leaves primary untouched` (adapter test reads raw store after load); `corrupt primary + valid v1 backup recovers and migrates`; `coordinator commits migrated v2 before first publish; second load sees schemaVersion 2 and migratedFrom null`; `migration commit CAS conflict leaves status storage_error`.
- [ ] **Step 2: Run** `pnpm vitest run tests/core/migration.test.ts tests/adapters tests/app` — Expected: FAIL.
- [ ] **Step 3: Implement**; storage uses `parseSaveEnvelope` for both primary and backup; keep DB name `mindsisekai-p0-db` and lock name (existing saves must load).
- [ ] **Step 4: Run** same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(save): migrate schema v1 saves to v2 with durable commit on load`

---

### Task 6: Production (Shared Recipe Engine)

**Files:**
- Create: `src/core/production.ts`
- Modify: `src/core/activity.ts`, `src/core/dispatch.ts`
- Test: `tests/core/production.test.ts`

**Interfaces:**
- Consumes: `applyItemDelta`, `canApplyItemDelta`, `countItem`, `assertCanStartRewardActivity`, `computeActionDurationMs`, `applyExpGain`
- Produces: `startCraft(draft, recipeId, actionId, nowMs): DomainEvent[]` (validates inputs present + final capacity after consuming inputs; duration `computeActionDurationMs(base, 1)`), `completeCraft(draft, nowMs): DomainEvent[]` (re-validates; equipment output gets `instanceId = 'eq-' + nextInstanceSeq++`)

- [ ] **Step 1: Write failing tests**:
  - `smelt consumes 2 iron_ore only at completion (3,000 ms) and gives 1 iron_ingot, +8 char, +6 smithing`
  - `stop before completion consumes nothing and gives nothing`
  - `craft_iron_sword gives +10 crafting EXP and an equipment instance eq-1; second craft gives eq-2`
  - `start rejected with missing_inputs when inputs are short`
  - `completion stops with inventory_full and keeps inputs when output no longer fits` (Review Focus 1: fill other 7 slots with full stacks + inputs in last slot partially)
  - `discarding an input mid-craft stops with missing_inputs at completion` (Review Focus 2)
  - `oversized TICK completes exactly one craft`
- [ ] **Step 2: Run** `pnpm vitest run tests/core/production.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): add shared recipe engine for smithing and crafting`

---

### Task 7: Equipment (Equip / Unequip / Swap)

**Files:**
- Create: `src/core/equipment.ts`
- Modify: `src/core/dispatch.ts`
- Test: `tests/core/equipment.test.ts`

**Interfaces:**
- Consumes: `computeCharacterStats`, `reject`
- Produces: `equipFromSlot(draft, slotIndex, nowMs): DomainEvent[]` (swap puts the old instance into the same bag slot), `unequip(draft, equipSlot, nowMs): DomainEvent[]` (needs one empty slot), `equippedItemIds(state): ItemId[]`, `currentStats(state): CharacterStats`. After any change: `currentHp = min(currentHp, maxHp)`.

- [ ] **Step 1: Write failing tests**: `equip pickaxe frees its bag slot and next mining lasts 4,000 ms`; `swap axe keeps bag slot count unchanged`; `unequip with full bag rejected inventory_full, state unchanged`; `equip rejected busy while gathering paused`; `equip rejected busy while encounter exists`; `equipping a material slot rejected invalid_slot`; `currentHp never increases on equip/unequip`.
- [ ] **Step 2: Run** `pnpm vitest run tests/core/equipment.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): add atomic equip, unequip and swap`

---

### Task 8: Reward Resolver & Pending Loot

**Files:**
- Create: `src/core/rewards.ts`
- Modify: `src/core/dispatch.ts`
- Test: `tests/core/rewards.test.ts`

**Interfaces:**
- Consumes: `RewardTable`, `nextFloat`, `canApplyItemDelta`, `applyItemDelta`
- Produces:
  - `PendingLootEntry = { entryId: string; itemId: ItemId; quantity: number }`, `PendingLootBundle = { bundleId: string; sourceEncounterId: string; entries: PendingLootEntry[] }`
  - `resolveRewardTable(table: RewardTable, rng: RngState): ItemQty[]` — draw order: guaranteed (no draw) → each independent entry in definition order (one draw: hit if `u < chance`) → each weighted pool × `draws` (one draw: `u × totalWeight`, walk entries in order); merges same `itemId`
  - `deliverVictoryItems(draft, items: ItemQty[], encounterId: string): { toBag: boolean }` — all fit → bag; else bundle with `entryId = encounterId + ':' + index` (A5)
  - `claimPendingLoot(draft, entryId: string | undefined, nowMs)`, `discardPendingLoot(draft, nowMs)` — bundle becomes `null` when empty

- [ ] **Step 1: Write failing tests**: `slime table always yields 1 slime_gel and 0–1 iron_ore`; `beetle table yields 2 iron_ore + exactly 1 of slime_gel/iron_ingot`; `same RngState clone resolves identically`; `weighted pool 70/30 within ±2% over 20,000 resolutions`; `full bag creates one bundle with stable entryIds`; `Claim All rejected inventory_full when not all fit, bundle unchanged`; `Claim Item moves only that entry`; `discard clears bundle`; `claim with no bundle rejected`.
- [ ] **Step 2: Run** `pnpm vitest run tests/core/rewards.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): add reward resolver and bounded pending loot`

---

### Task 9: Combat Engine — Encounter Start & Timeline Simulation

**Files:**
- Create: `src/core/combat.ts`
- Modify: `src/core/dispatch.ts`
- Test: `tests/core/combat.test.ts`

**Interfaces:**
- Consumes: `computeDamage`, `currentStats`, `assertCanStartRewardActivity`, `deliverVictoryItems`, `resolveRewardTable`, `applyExpGain`
- Produces:
  - `EncounterState = { encounterId: string; enemyId: EnemyId; status: 'running' | 'paused'; enemyHp: number; playerAction: { skillId: CombatSkillId; remainingMs: number } | null; enemyAction: { skillId: 'enemy_attack' | 'shell_bash'; remainingMs: number }; enemyCooldownMs: number; guardedRemainingMs: number }`
  - `startEncounter(draft, enemyId, encounterId, nowMs)` — first enemy action chosen by A3
  - `useCombatSkill(draft, skillId, nowMs)` — rejects when encounter not running, player action pending, or cooldown > 0
  - `tickCombat(draft, deltaMs, nowMs): DomainEvent[]` — also ticks `cooldowns` when no encounter is running
  - `endEncounter(draft, outcome, nowMs): DomainEvent[]` — shared by victory/defeat/retreat (Task 10 adds retreat command)

Timeline algorithm (`tickCombat`) — the part the signature does not fix:

```text
remaining = deltaMs
while remaining > 0 and encounter running:
  step = min(remaining, playerAction?.remainingMs ?? ∞, enemyAction.remainingMs,
             guardedRemainingMs > 0 ? guardedRemainingMs : ∞)
  subtract step from: remaining, playerAction, enemyAction, guarded, all player cooldowns, enemyCooldownMs (floor 0)
  if playerAction reached 0: resolve it (damage or guarded=4000), start its cooldown, clear it; if enemyHp ≤ 0 → victory, stop
  if guarded reached 0 this step (and was > 0 before): emit STATUS_CHANGED inactive
  if enemyAction reached 0: resolve hit (incomingMultiplier 0.6 if guarded > 0); start shell_bash CD if used;
     if currentHp ≤ 0 → defeat, stop; else pick next enemy action (A3)
remaining time after an encounter ends still ticks player cooldowns
```

- [ ] **Step 1: Write failing tests**:
  - `L1 no gear vs slime: five basic attacks win at 7,500 ms; player HP 35` (enemy hits 5 at 2,200/4,400/6,600)
  - `tie at 2,200 ms: player slash that kills resolves first; player takes no damage` (slash issued at 400 ms, slime HP preset 11)
  - `guard reduces slime hit to 3 and refreshes duration on reapply without stacking`
  - `guarded expiring at exactly the enemy hit timestamp does not reduce that hit` (A4)
  - `beetle opens with shell_bash for 14 damage, then basic 10 until CD 6,000 ms ends`
  - `slash rejected with cooldown 5,000 ms after completion; available again after 5,000 ms`
  - `huge TICK 60,000 ms with idle player resolves enemy hits in order and ends in exactly one defeat` (Review Focus 3)
  - `victory commits +20 char / +10 combat EXP, loot and RNG state in one transaction; invariant failure leaves RNG unchanged`
  - `START_ENCOUNTER rejected busy while gathering, pending_loot_unclaimed with bundle`
- [ ] **Step 2: Run** `pnpm vitest run tests/core/combat.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): add timed 1v1 combat with player-first tie-break`

---

### Task 10: Defeat Recovery, Retreat & Encounter Pause

**Files:**
- Modify: `src/core/combat.ts`, `src/core/dispatch.ts`
- Test: `tests/core/combat.test.ts`

**Interfaces:**
- Produces: `retreat(draft, nowMs)`, `pauseEncounter(draft, reason, nowMs)`, `resumeEncounter(draft, nowMs)`; defeat sets `currentHp = max(1, floor(maxHp × 0.5))`

- [ ] **Step 1: Write failing tests**: `defeat at L1 sets HP 25, no EXP, no items, encounter null`; `retreat keeps current HP, clears guarded, cancels pending action without effect or cooldown`; `retreat then immediate START_ENCOUNTER keeps slash cooldown remaining` (Review Focus 4); `paused encounter ignores TICK (no enemy hits, no cooldown change)`; `resume continues exact remainingMs`; `retreat while paused allowed`.
- [ ] **Step 2: Run** `pnpm vitest run tests/core/combat.test.ts` — Expected: FAIL on new tests.
- [ ] **Step 3: Implement.** Paused encounter freezes player cooldowns too (all simulation for that Life pauses).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): add defeat recovery, retreat and encounter pause`

---

### Task 11: Coordinator Integration (Lifecycle, Reload, Action IDs, Seed)

**Files:**
- Modify: `src/app/coordinator.ts`, `src/main.tsx`
- Test: `tests/app/coordinator.test.ts`

**Interfaces:**
- Consumes: `dispatchGameCommand`, `createInitialGameState({ …, rngSeed })`
- Produces: `nextActionId(prefix: 'gather' | 'craft' | 'enc'): string`; `GameCoordinatorDeps.rngSeedSource?: () => number` (default `crypto.getRandomValues(new Uint32Array(1))[0]`); lifecycle hide pauses the running activity **or** encounter with reason `lifecycle`; `continueGame()` converts any `running` activity/encounter to `paused`; auto-tick runs while activity running, encounter running, any cooldown > 0, or any node respawning.

- [ ] **Step 1: Write failing tests**: `hide during encounter pauses it; reload restores paused encounter with same enemyHp and remainingMs`; `reload with pending loot restores identical entryIds and items`; `reload after victory gives no duplicate EXP or loot (completedActionIds contains encounterId)`; `new game uses injected rngSeedSource`; `storage failure during victory commit keeps previous committed state and halts`.
- [ ] **Step 2: Run** `pnpm vitest run tests/app` — Expected: FAIL.
- [ ] **Step 3: Implement.** Victory/defeat/retreat push `encounterId` into `completedActionIds`; `START_ENCOUNTER` rejects reused IDs with `duplicate_action`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): wire P1 commands, encounter lifecycle and RNG seed into coordinator`

---

### Task 12: Playable P1 UI

**Files:**
- Rename: `src/ui/components/MiningPanel.tsx` → `GatheringPanel.tsx`
- Create: `src/ui/components/CraftingPanel.tsx`, `EquipmentPanel.tsx`, `CombatPanel.tsx`, `PendingLootPanel.tsx`
- Modify: `src/ui/App.tsx`, `src/ui/App.css`, `CharacterPanel.tsx`, `InventoryPanel.tsx`, `EventLogPanel.tsx`
- Test: `tests/ui/app.test.tsx` (intent dispatch only, per AGENTS.md no styling tests)

**Interfaces:**
- Consumes: `CoordinatorSnapshot`, `CONTENT`, `currentStats(state)`, command types
- Produces: UI only. Disabled buttons show the rejection reason from a pure read helper `explainStartBlock(state, intent): RejectionCode | null` added to `requirements.ts` (same checks as the core guards; no duplicated rules in UI).

Panels: Character (HP `current/max`, ATK/ARM, 5 proficiency tracks); Gathering (2 nodes, charges, respawn, progress, Start/Pause/Resume/Stop, stop reason); Crafting (4 recipes, inputs owned/required, Start/Pause/Resume/Stop); Equipment (3 slots, Unequip); Inventory (8 slots, `qty/20`, Equip button on equipment, Discard with confirm); Combat (enemy select, both HP bars, player/enemy action progress, skill buttons with cooldown, Retreat, outcome); Pending Loot (entries, Claim Item, Claim All, Discard with confirm); Event Log (new event names).

- [ ] **Step 1: Write failing tests**: `clicking Smelt dispatches START_CRAFT smelt_iron_ingot`; `Slash button disabled with remaining cooldown text`; `Claim All dispatches CLAIM_PENDING_LOOT without entryId`; `Discard Pending Loot requires confirm before dispatch`; `Start Gathering disabled with pending_loot_unclaimed reason`.
- [ ] **Step 2: Run** `pnpm vitest run tests/ui` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `pnpm vitest run tests/ui && pnpm build` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): add gathering, crafting, equipment, combat and pending loot panels`

---

### Task 13: P1 Regression Suite, Browser Check & Docs

**Files:**
- Create: `tests/regression/p1-regression.test.ts`
- Modify: `AGENTS.md` (Project Summary: P1 existing; Project Structure), `README.md`

**Interfaces:** Consumes everything; coordinator with `ManualClockAdapter`, `InMemoryStorageAdapter`, `MemoryWriterLockAdapter`.

- [ ] **Step 1: Write the suite** (each test through the coordinator):
  - V01 New game v2 state (8 slots, HP 50, all tracks L1, RNG persisted)
  - V02 Woodcutting 4,000 ms, 3 charges, respawn 10,000 ms
  - V03 Smelt: consume on completion only
  - V04 Craft pickaxe → equip → mining 4,000 ms
  - V05 Craft axe → equip → woodcutting 3,200 ms
  - V06 Craft sword → ATK 14 → slime dies in 3 basic attacks
  - V07 Recipe output full → `inventory_full`, inputs kept
  - V08 Equip blocked while activity paused / encounter exists
  - V09 Slime victory: EXP, loot, RNG advanced once
  - V10 Beetle opening `shell_bash` 14 damage, CD 6,000 ms
  - V11 Player-first tie-break
  - V12 Guard `-40%`, refresh no stack
  - V13 Defeat → HP 50% of max, no rewards
  - V14 Retreat keeps HP + cooldowns, clears guarded
  - V15 Full bag victory → bundle ≤ 4 entries, blocks new activity
  - V16 Claim Item / Claim All / Discard
  - V17 Reload restores pending loot with same IDs, no reroll
  - V18 Reload mid-encounter → paused, exact timers
  - V19 v1 save migrates, durable v2 commit, no reward change
  - V20 Level curve: character reaches L3 at 50+75 EXP, threshold 260 next; cap L10 exp 0
- [ ] **Step 2: Run** `pnpm vitest run tests/regression` — Expected: P0 T01–T16 and V01–V20 PASS (fix code, not tests, on failure).
- [ ] **Step 3: Run** `pnpm test:run && pnpm typecheck && pnpm build` — Expected: all PASS.
- [ ] **Step 4: Manual browser check** (`pnpm dev`, record results in the completion summary): load an existing P0 save from P0 build → migrated; full loop gather → smelt → craft → equip → fight slime and beetle; hide tab during combat → paused; second tab → lock denied; reload with pending loot.
- [ ] **Step 5: Update** `AGENTS.md` Project Summary (P1 = existing implementation) and Project Structure; README run guide.
- [ ] **Step 6: Commit** `test(p1): add V01-V20 vertical slice regression and update docs`
