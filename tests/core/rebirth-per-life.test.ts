import { describe, expect, it } from 'vitest';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { previewRebirth } from '../../src/core/rebirth';
import { applyCommittedEventReactions } from '../../src/core/records';
import type { DomainEvent, GameState } from '../../src/core/types';

function fresh(): GameState {
  return createInitialGameState({
    characterName: 'Hero',
    saveId: 'per-life',
    nowMs: 1000,
    rngSeed: 7,
    originId: 'human',
  });
}

function bossVictory(): DomainEvent {
  return {
    type: 'ENCOUNTER_ENDED',
    enemyId: 'ancient_guardian',
    outcome: 'victory',
    itemsGained: [],
    pendingLootCreated: false,
  } as unknown as DomainEvent;
}

describe('Rebirth per-life rules (playtest r1228 findings)', () => {
  it('a boss clear from a previous life does not make a fresh Lv 1 life eligible', () => {
    const state = fresh();
    state.records.achievements.push('first_boss_clear');
    state.rebirth.count = 1;
    state.rebirth.lifeId = 'life-2';

    expect(previewRebirth(state).eligible).toBe(false);
  });

  it('defeating the Ancient Guardian in this life makes it eligible below Lv 5', () => {
    const state = fresh();
    applyCommittedEventReactions(state, [bossVictory()], 2000);

    expect(state.rebirth.bossClearedThisLife).toBe(true);
    expect(previewRebirth(state).eligible).toBe(true);
  });

  it('records bossCleared per life and resets the flag for the next life', () => {
    const state = fresh();
    applyCommittedEventReactions(state, [bossVictory()], 2000);
    const first = dispatchGameCommand(
      state,
      { type: 'CONFIRM_REBIRTH', previewRevision: state.revision, originId: 'human' },
      3000
    );
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.nextState.rebirth.history[0]?.bossCleared).toBe(true);
    expect(first.nextState.rebirth.bossClearedThisLife).toBe(false);

    const life2 = first.nextState;
    life2.character.level = 5;
    const second = dispatchGameCommand(
      life2,
      { type: 'CONFIRM_REBIRTH', previewRevision: life2.revision, originId: 'human' },
      4000
    );
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.nextState.rebirth.history[1]?.bossCleared).toBe(false);
  });

  it('does not offer or accept the legacy Wanderer origin on rebirth', () => {
    const state = fresh();
    state.character.level = 5;

    expect(previewRebirth(state).origins).not.toContain('wanderer');
    const res = dispatchGameCommand(
      state,
      { type: 'CONFIRM_REBIRTH', previewRevision: state.revision, originId: 'wanderer' },
      3000
    );
    expect(res.ok).toBe(false);
  });
});
