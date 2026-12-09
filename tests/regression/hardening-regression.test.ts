import { describe, expect, it } from 'vitest';
import { ManualClockAdapter } from '../../src/adapters/clock';
import { ManualLifecycleAdapter } from '../../src/adapters/lifecycle';
import { InMemoryStorageAdapter } from '../../src/adapters/storage';
import { MemoryWriterLockAdapter } from '../../src/adapters/writer-lock';
import { GameCoordinator } from '../../src/app/coordinator';
import { RULES } from '../../src/core/content';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import type { GameState, SaveEnvelope } from '../../src/core/types';
import v1Fixture from '../migration/fixtures/v1.json';
import v2Fixture from '../migration/fixtures/v2.json';
import v3Fixture from '../migration/fixtures/v3.json';
import v4Fixture from '../migration/fixtures/v4.json';
import v5Fixture from '../migration/fixtures/v5.json';
import v6Fixture from '../migration/fixtures/v6.json';

function harness(storage = new InMemoryStorageAdapter(), clock = new ManualClockAdapter(1000)) {
  const coordinator = new GameCoordinator({
    clock,
    storage,
    writerLock: new MemoryWriterLockAdapter(),
    lifecycle: new ManualLifecycleAdapter(),
    autoTickIntervalMs: 0,
    rngSeedSource: () => 77,
  });
  return { coordinator, storage, clock };
}

function envelopeOf(state: GameState, savedAtMs = state.lastUpdatedAtMs): SaveEnvelope {
  return {
    schemaVersion: 7,
    contentVersion: 1,
    saveId: state.saveId,
    revision: state.revision,
    savedAtMs,
    state,
  };
}

function mustDispatch(state: GameState, cmd: Parameters<typeof dispatchGameCommand>[1], nowMs: number) {
  const res = dispatchGameCommand(state, cmd, nowMs);
  if (!res.ok) throw new Error(`${cmd.type}: ${res.reason}`);
  return res;
}

function expectGapFree(seqs: number[]) {
  expect(seqs).toEqual(seqs.map((_, i) => i + 1));
}

describe('Pre-Playtest Core Hardening Regression (H01–H10)', () => {
  it('H01: new game is v7, contentVersion 1, empty ring, nextEventSeq 1', async () => {
    const { coordinator, storage } = harness();
    await coordinator.init();
    await coordinator.newGame('H01');
    const state = coordinator.getSnapshot().state!;
    expect(state.schemaVersion).toBe(7);
    expect(state.recentActionIds).toEqual([]);
    expect(state.nextEventSeq).toBe(1);
    const loaded = await storage.load();
    expect(loaded.status === 'ok' && loaded.envelope.contentVersion).toBe(1);
  });

  it('H02: every fixture v1–v6 loads, commits as v7 and reloads without migration', async () => {
    const fixtures = [v1Fixture, v2Fixture, v3Fixture, v4Fixture, v5Fixture, v6Fixture];
    for (const [index, data] of fixtures.entries()) {
      const storage = new InMemoryStorageAdapter();
      storage.seedRawCurrentForTest(structuredClone(data));
      const first = harness(storage);
      await first.coordinator.init();
      expect(await first.coordinator.continueGame()).toBe(true);
      expect(first.coordinator.getSnapshot().state!.schemaVersion).toBe(7);
      await first.coordinator.dispose();
      const reloaded = await storage.load();
      expect(reloaded.status).toBe('ok');
      if (reloaded.status === 'ok') {
        expect(reloaded.migratedFrom, `fixture v${index + 1}`).toBeNull();
        expect(reloaded.envelope.schemaVersion).toBe(7);
      }
    }
  });

  it('H03: 4 hours of repeat woodcutting sessions keep the ring bounded and the save size flat', () => {
    let state = createInitialGameState({ characterName: 'H03', saveId: 'h03', nowMs: 0, rngSeed: 3 });
    let now = 0;
    let session = 0;
    let sizeAtTwoHours = 0; // ring saturates after 256 sessions (~1.6 h)
    while (now < 4 * 60 * 60 * 1000) {
      session += 1;
      state = mustDispatch(
        state,
        { type: 'START_GATHERING', nodeId: 'starter_oak_tree', actionId: `oak-session-${session}`, repeat: 'repeat_until_stop' },
        now
      ).nextState;
      now += 12000;
      state = mustDispatch(state, { type: 'TICK', deltaMs: 12000 }, now).nextState;
      // Repeat now waits on the depleted tree (D6 amended), so each session ends with an explicit Stop
      state = mustDispatch(state, { type: 'STOP_ACTIVITY' }, now).nextState;
      const slot = state.inventory.slots.findIndex((s) => s !== null);
      if (slot >= 0) {
        state = mustDispatch(state, { type: 'DISCARD_ITEM', slotIndex: slot, quantity: state.inventory.slots[slot]!.kind === 'stack' ? (state.inventory.slots[slot] as { quantity: number }).quantity : 1 }, now).nextState;
      }
      now += 10000;
      state = mustDispatch(state, { type: 'TICK', deltaMs: 10000 }, now).nextState;
      if (sizeAtTwoHours === 0 && now >= 2 * 60 * 60 * 1000) {
        sizeAtTwoHours = JSON.stringify(envelopeOf(state)).length;
      }
    }
    expect(session).toBeGreaterThan(RULES.recentActionIdLimit);
    expect(state.recentActionIds.length).toBeLessThanOrEqual(RULES.recentActionIdLimit);
    const sizeAtFourHours = JSON.stringify(envelopeOf(state)).length;
    expect(sizeAtFourHours).toBeLessThanOrEqual(sizeAtTwoHours * 1.1);
  });

  it('H04: double START is rejected; state and seq unchanged', async () => {
    const { coordinator } = harness();
    await coordinator.init();
    await coordinator.newGame('H04');
    expect(await coordinator.dispatch({ type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'h04' })).toBe(true);
    const before = coordinator.getSnapshot().state!;
    expect(await coordinator.dispatch({ type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'h04' })).toBe(false);
    const after = coordinator.getSnapshot().state!;
    expect(after.revision).toBe(before.revision);
    expect(after.nextEventSeq).toBe(before.nextEventSeq);
  });

  it('H05: mid-repeat v6 migration completes the in-progress cycle once', async () => {
    const storage = new InMemoryStorageAdapter();
    storage.seedRawCurrentForTest(structuredClone(v6Fixture));
    const { coordinator, clock } = harness(storage, new ManualClockAdapter(v6Fixture.savedAtMs));
    await coordinator.init();
    expect(await coordinator.continueGame()).toBe(true);
    if (coordinator.getSnapshot().state!.activity.status === 'paused') {
      expect(await coordinator.dispatch({ type: 'RESUME_ACTIVITY' })).toBe(true);
    }
    clock.advance(3000);
    await coordinator.tick(3000);
    await coordinator.tick(1);
    const saveId = coordinator.getSnapshot().state!.saveId;
    const completions = (await storage.readEventLog(saveId)).filter(
      (e) => e.type === 'ACTIVITY_COMPLETED' && (e as { actionId: string }).actionId === 'fx-oak:2'
    );
    expect(completions).toHaveLength(1);
  });

  it('H06: unknown content ID uses the backup and leaves the primary untouched', async () => {
    const storage = new InMemoryStorageAdapter();
    const first = harness(storage);
    await first.coordinator.init();
    await first.coordinator.newGame('H06');
    await first.coordinator.dispatch({ type: 'START_MINING', actionId: 'h06' });
    const good = first.coordinator.getSnapshot().state!;
    await first.coordinator.dispose();
    const bad = structuredClone(good);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    bad.world.currentAreaId = 'removed_area' as any;
    storage.seedRawCurrentForTest(envelopeOf(bad));
    const second = harness(storage);
    await second.coordinator.init();
    expect(second.coordinator.getSnapshot().recoveredFromBackup).toBe(true);
    const again = await storage.load();
    expect(again.status === 'ok' && again.recoveredFromBackup).toBe(true);
  });

  it('H07: event seq is gap-free across 50 commands, a reload and a Rebirth', async () => {
    const storage = new InMemoryStorageAdapter();
    const seed = createInitialGameState({ characterName: 'H07', saveId: 'h07', nowMs: 1000, rngSeed: 7 });
    seed.character.level = 5;
    storage.seedRawCurrentForTest(envelopeOf(seed));
    const first = harness(storage);
    await first.coordinator.init();
    expect(await first.coordinator.continueGame()).toBe(true);
    for (let i = 0; i < 25; i += 1) {
      expect(await first.coordinator.dispatch({ type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: `h07-${i}` })).toBe(true);
      expect(await first.coordinator.dispatch({ type: 'STOP_ACTIVITY' })).toBe(true);
    }
    await first.coordinator.dispose();

    const second = harness(storage);
    await second.coordinator.init();
    expect(await second.coordinator.continueGame()).toBe(true);
    const preview = second.coordinator.previewRebirth()!;
    expect(preview.eligible).toBe(true);
    expect(
      await second.coordinator.dispatch({ type: 'CONFIRM_REBIRTH', previewRevision: preview.revision, originId: preview.origins[0]! })
    ).toBe(true);
    const log = await storage.readEventLog('h07');
    expectGapFree(log.map((e) => e.seq));
    expect(new Set(log.map((e) => e.lifeId)).size).toBe(2);
  });

  it('H08: a failed commit writes no events', async () => {
    const { coordinator, storage } = harness();
    await coordinator.init();
    await coordinator.newGame('H08');
    storage.failNextCommitMessage = 'quota';
    expect(await coordinator.dispatch({ type: 'START_MINING', actionId: 'h08' })).toBe(false);
    expect(await storage.readEventLog(coordinator.getSnapshot().state!.saveId)).toEqual([]);
  });

  it('H09: offline reconciliation events are persisted with source OFFLINE_RECONCILE', async () => {
    let state = createInitialGameState({ characterName: 'H09', saveId: 'h09', nowMs: 1000, rngSeed: 9 });
    state.offlineConsent = true;
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'h09', repeat: 'repeat_until_stop' },
      1000
    ).nextState;
    const storage = new InMemoryStorageAdapter();
    storage.seedRawCurrentForTest(envelopeOf(state, 1000));
    const { coordinator } = harness(storage, new ManualClockAdapter(11000));
    await coordinator.init();
    expect(await coordinator.continueGame()).toBe(true);
    const log = await storage.readEventLog('h09');
    expect(log.length).toBeGreaterThan(0);
    expect(log.every((e) => e.source === 'OFFLINE_RECONCILE')).toBe(true);
  });

  it('H10: exported JSONL line count equals readEventLog length', async () => {
    const { coordinator, storage } = harness();
    await coordinator.init();
    await coordinator.newGame('H10');
    await coordinator.dispatch({ type: 'START_MINING', actionId: 'h10' });
    await coordinator.tick(5000);
    const text = await coordinator.exportEventLog();
    const log = await storage.readEventLog(coordinator.getSnapshot().state!.saveId);
    expect(log.length).toBeGreaterThan(0);
    expect(text.trim().split('\n')).toHaveLength(log.length);
  });
});
