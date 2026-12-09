import { describe, expect, it } from 'vitest';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { parseSaveEnvelope } from '../../src/core/migration';
import { previewRebirth } from '../../src/core/rebirth';
import { reconcileOffline } from '../../src/core/reconciliation';
import type { GameState } from '../../src/core/types';

function fresh(): GameState {
  return createInitialGameState({ characterName: 'Ev', saveId: 'ev-1', nowMs: 0, rngSeed: 9 });
}

function mustDispatch(state: GameState, cmd: Parameters<typeof dispatchGameCommand>[1], nowMs: number) {
  const res = dispatchGameCommand(state, cmd, nowMs);
  if (!res.ok) throw new Error(res.reason);
  return res;
}

describe('Hardening Task 4: Event Identity Stamping', () => {
  it('events from one TICK get consecutive seq, the post-commit revision, lifeId and source', () => {
    const started = mustDispatch(
      fresh(),
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'g1' },
      0
    );
    expect(started.events.map((e) => e.seq)).toEqual([1]);
    const tick = mustDispatch(started.nextState, { type: 'TICK', deltaMs: 5000 }, 5000);
    expect(tick.events.length).toBeGreaterThanOrEqual(2);
    expect(tick.events.map((e) => e.seq)).toEqual(tick.events.map((_, i) => 2 + i));
    for (const e of tick.events) {
      expect(e.revision).toBe(tick.nextState.revision);
      expect(e.lifeId).toBe(tick.nextState.rebirth.lifeId);
      expect(e.source).toBe('TICK');
    }
    expect(tick.nextState.nextEventSeq).toBe(2 + tick.events.length);
  });

  it('rejected command returns no events and nextEventSeq is unchanged', () => {
    const state = fresh();
    const res = dispatchGameCommand(state, { type: 'RESUME_ACTIVITY' }, 0);
    expect(res.ok).toBe(false);
    expect(state.nextEventSeq).toBe(1);
  });

  it('seq continues across transactions and across envelope parse/reload', () => {
    const a = mustDispatch(fresh(), { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'g2' }, 0);
    const reloaded = parseSaveEnvelope({
      schemaVersion: 7,
      contentVersion: 1,
      saveId: a.nextState.saveId,
      revision: a.nextState.revision,
      savedAtMs: 0,
      state: a.nextState,
    })!.envelope.state;
    const b = mustDispatch(reloaded, { type: 'STOP_ACTIVITY' }, 10);
    expect(b.events[0]!.seq).toBe(a.events.at(-1)!.seq + 1);
  });

  it('CONFIRM_REBIRTH events carry the new lifeId and seq does not reset', () => {
    let state = fresh();
    state.character.level = 5;
    state = mustDispatch(state, { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'g3' }, 0).nextState;
    state = mustDispatch(state, { type: 'STOP_ACTIVITY' }, 10).nextState;
    const seqBefore = state.nextEventSeq;
    const oldLifeId = state.rebirth.lifeId;
    const preview = previewRebirth(state);
    expect(preview.eligible).toBe(true);
    const res = mustDispatch(
      state,
      { type: 'CONFIRM_REBIRTH', previewRevision: preview.revision, originId: preview.origins[0]! },
      20
    );
    expect(res.nextState.rebirth.lifeId).not.toBe(oldLifeId);
    expect(res.events.length).toBeGreaterThan(0);
    expect(res.events[0]!.seq).toBe(seqBefore);
    for (const e of res.events) expect(e.lifeId).toBe(res.nextState.rebirth.lifeId);
  });

  it('offline reconciliation events use source OFFLINE_RECONCILE', () => {
    let state = fresh();
    state.offlineConsent = true;
    state = mustDispatch(
      state,
      { type: 'START_GATHERING', nodeId: 'starter_ore_vein', actionId: 'g4', repeat: 'repeat_until_stop' },
      0
    ).nextState;
    const rec = reconcileOffline(state, 10000);
    expect(rec.events.length).toBeGreaterThan(0);
    expect(rec.events.map((e) => e.seq)).toEqual(rec.events.map((_, i) => state.nextEventSeq + i));
    for (const e of rec.events) {
      expect(e.source).toBe('OFFLINE_RECONCILE');
      expect(e.revision).toBe(rec.nextState.revision);
    }
  });

  it('clock anomaly note is committed with a revision bump', () => {
    const state = createInitialGameState({ characterName: 'Ev', saveId: 'ev-2', nowMs: 5000, rngSeed: 9 });
    const rec = reconcileOffline(state, 4000);
    expect(rec.summary.clockAnomaly).toBe(true);
    expect(rec.events).toHaveLength(1);
    expect(rec.nextState.revision).toBe(state.revision + 1);
    expect(rec.events[0]!.revision).toBe(rec.nextState.revision);
  });
});
