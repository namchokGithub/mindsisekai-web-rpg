import { describe, expect, it } from 'vitest';
import { ManualClockAdapter } from '../../src/adapters/clock';
import { ManualLifecycleAdapter } from '../../src/adapters/lifecycle';
import { InMemoryStorageAdapter } from '../../src/adapters/storage';
import { MemoryWriterLockAdapter } from '../../src/adapters/writer-lock';
import { GameCoordinator } from '../../src/app/coordinator';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { previewRebirth } from '../../src/core/rebirth';

function createV1Coordinator(storage = new InMemoryStorageAdapter(), nowMs = 1000) {
  const clock = new ManualClockAdapter(nowMs);
  const lock = new MemoryWriterLockAdapter();
  const lifecycle = new ManualLifecycleAdapter();
  const coordinator = new GameCoordinator({
    clock,
    storage,
    writerLock: lock,
    lifecycle,
    autoTickIntervalMs: 0,
    rngSeedSource: () => 42,
  });
  return { coordinator, storage, clock, lock, lifecycle };
}

describe('P4 V1 Acceptance Gate (Review Focus #1–#5)', () => {
  it('Review Focus #1: Stale Rebirth preview revision is rejected and resets nothing', () => {
    let state = createInitialGameState({
      characterName: 'Aria',
      saveId: 'acc-1',
      nowMs: 1000,
      rngSeed: 1,
    });
    state.character.level = 5;
    state.character.currentHp = 90;
    state.wallet.gold = 100;

    const preview = previewRebirth(state);
    expect(preview.eligible).toBe(true);
    const staleRev = preview.revision;

    // Another command commits revision N+1
    const buy = dispatchGameCommand(state, { type: 'BUY_ITEM', itemId: 'wheat_seed', quantity: 1 }, 2000);
    expect(buy.ok).toBe(true);
    if (!buy.ok) return;
    state = buy.nextState;
    expect(state.revision).toBe(staleRev + 1);

    // Confirming with stale revision MUST fail without resetting anything
    const res = dispatchGameCommand(
      state,
      { type: 'CONFIRM_REBIRTH', previewRevision: staleRev, originId: 'dwarf' },
      3000
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain('stale rebirth preview');
    expect(state.rebirth.count).toBe(0);
    expect(state.rebirth.lifeId).toBe('life-1');
    expect(state.character.level).toBe(5);
  });

  it('Review Focus #2: Storage failure during Rebirth commit preserves old Life and Rebirth Count', async () => {
    const storage = new InMemoryStorageAdapter();
    const initial = createInitialGameState({
      characterName: 'Aria',
      saveId: 'acc-2',
      nowMs: 1000,
      rngSeed: 1,
    });
    initial.character.level = 5;
    initial.character.currentHp = 90;
    await storage.commit(
      {
        schemaVersion: 7,
        contentVersion: 1,
        saveId: initial.saveId,
        revision: initial.revision,
        savedAtMs: 1000,
        state: initial,
      },
      null
    );

    const { coordinator } = createV1Coordinator(storage, 2000);
    await coordinator.init();
    expect(await coordinator.continueGame()).toBe(true);

    const preview = coordinator.previewRebirth()!;
    expect(preview.eligible).toBe(true);

    // Inject storage write failure on the Rebirth commit
    storage.failNextCommitMessage = 'Simulated disk full during Rebirth';
    const ok = await coordinator.dispatch({
      type: 'CONFIRM_REBIRTH',
      previewRevision: preview.revision,
      originId: 'dwarf',
    });

    expect(ok).toBe(false);
    const snap = coordinator.getSnapshot();
    expect(snap.status).toBe('storage_error');
    expect(snap.state?.rebirth.count).toBe(0);
    expect(snap.state?.rebirth.lifeId).toBe('life-1');
    expect(snap.state?.character.level).toBe(5);

    await coordinator.dispose();
  });

  it('Review Focus #3: Lifetime achievement unlocked in Life 1 cannot be claimed again in Life 2', () => {
    let state = createInitialGameState({
      characterName: 'Aria',
      saveId: 'acc-3',
      nowMs: 1000,
      rngSeed: 1,
    });

    // Life 1: gather -> unlocks first_gather
    let res = dispatchGameCommand(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'l1-g1' },
      2000
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    res = dispatchGameCommand(res.nextState, { type: 'TICK', deltaMs: 5000 }, 7000);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.events.some((e) => e.type === 'ACHIEVEMENT_UNLOCKED' && e.achievementId === 'first_gather')).toBe(true);
    state = res.nextState;

    // Make eligible and Rebirth to Life 2
    state.character.level = 5;
    state.character.currentHp = 90;
    const preview = previewRebirth(state);
    const reb = dispatchGameCommand(
      state,
      { type: 'CONFIRM_REBIRTH', previewRevision: preview.revision, originId: 'human' },
      8000
    );
    expect(reb.ok).toBe(true);
    if (!reb.ok) return;
    state = reb.nextState;
    expect(state.rebirth.lifeId).toBe('life-2');
    expect(state.records.lifetimeClaimedAchievements).toContain('first_gather');

    // Life 2: gather again -> MUST NOT re-unlock or emit ACHIEVEMENT_UNLOCKED
    res = dispatchGameCommand(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'l2-g1' },
      9000
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    res = dispatchGameCommand(res.nextState, { type: 'TICK', deltaMs: 5000 }, 14000);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.events.some((e) => e.type === 'ACHIEVEMENT_UNLOCKED' && e.achievementId === 'first_gather')).toBe(false);
    expect(res.nextState.records.achievements.filter((a) => a === 'first_gather')).toHaveLength(1);
    expect(res.nextState.records.lifetimeClaimedAchievements.filter((a) => a === 'first_gather')).toHaveLength(1);
  });

  it('Review Focus #4: Importing tampered or future-version save is rejected and leaves current save untouched', async () => {
    const { coordinator, storage } = createV1Coordinator();
    await coordinator.init();
    expect(await coordinator.newGame('OriginalHero', 'human')).toBe(true);
    const exportedOriginal = coordinator.exportSaveJson()!;
    const beforeState = coordinator.getSnapshot().state!;

    // Future schemaVersion 7 -> rejected
    const futurePayload = JSON.parse(exportedOriginal);
    futurePayload.schemaVersion = 8;
    expect(await coordinator.importSaveJson(JSON.stringify(futurePayload))).toBe(false);
    expect(coordinator.getSnapshot().state?.saveId).toBe(beforeState.saveId);
    expect(coordinator.getSnapshot().state?.character.name).toBe('OriginalHero');

    // Tampered gold -> rejected
    const tamperedPayload = JSON.parse(exportedOriginal);
    tamperedPayload.state.wallet.gold = -999;
    expect(await coordinator.importSaveJson(JSON.stringify(tamperedPayload))).toBe(false);
    expect(coordinator.getSnapshot().state?.wallet.gold).toBe(beforeState.wallet.gold);

    // Valid import of another save -> succeeds and rotates previous save into backup
    const other = createInitialGameState({
      characterName: 'ImportedHero',
      saveId: 'imported-save-1',
      nowMs: 5000,
      rngSeed: 77,
    });
    const otherJson = JSON.stringify({
      schemaVersion: 7,
      contentVersion: 1,
      saveId: other.saveId,
      revision: other.revision,
      savedAtMs: 5000,
      state: other,
    });
    expect(await coordinator.importSaveJson(otherJson)).toBe(true);
    expect(coordinator.getSnapshot().state?.character.name).toBe('ImportedHero');

    // Corrupt current -> storage.load() recovers OriginalHero from backup
    storage.seedRawCurrentForTest({ broken: true });
    const recovered = await storage.load();
    expect(recovered.status).toBe('ok');
    if (recovered.status === 'ok') {
      expect(recovered.recoveredFromBackup).toBe(true);
      expect(recovered.envelope.state.character.name).toBe('OriginalHero');
    }

    await coordinator.dispose();
  });

  it('Review Focus #5: Rebirth with pending loot requires explicit discard confirmation', () => {
    const state = createInitialGameState({
      characterName: 'Aria',
      saveId: 'acc-5',
      nowMs: 1000,
      rngSeed: 1,
    });
    state.character.level = 5;
    state.character.currentHp = 90;
    state.pendingLoot = {
      bundleId: 'b-1',
      sourceEncounterId: 'enc-1',
      entries: [{ entryId: 'enc-1:0', itemId: 'slime_gel', quantity: 1 }],
    };

    const preview = previewRebirth(state);
    expect(preview.eligible).toBe(true);
    expect(preview.hasPendingLoot).toBe(true);

    // Without discard confirmation -> rejected
    const blocked = dispatchGameCommand(
      state,
      {
        type: 'CONFIRM_REBIRTH',
        previewRevision: preview.revision,
        originId: 'beastkin',
        confirmDiscardPendingLoot: false,
      },
      2000
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.reason).toContain('pending_loot_unclaimed');

    // With explicit discard confirmation -> succeeds and clears pendingLoot
    const confirmed = dispatchGameCommand(
      state,
      {
        type: 'CONFIRM_REBIRTH',
        previewRevision: preview.revision,
        originId: 'beastkin',
        confirmDiscardPendingLoot: true,
      },
      2000
    );
    expect(confirmed.ok).toBe(true);
    if (confirmed.ok) {
      expect(confirmed.nextState.pendingLoot).toBeNull();
      expect(confirmed.nextState.rebirth.count).toBe(1);
      expect(confirmed.nextState.rebirth.lifeId).toBe('life-2');
    }
  });
});
