import { describe, expect, it } from 'vitest';
import { chooseAutoCombatSkill } from '../../src/core/auto-combat';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import type { GameState } from '../../src/core/types';

function inFight(): GameState {
  let state = createInitialGameState({ characterName: 'Aria', saveId: 'acb', nowMs: 0, rngSeed: 1 });
  const res = dispatchGameCommand(
    state,
    { type: 'START_ENCOUNTER', enemyId: 'green_slime', encounterId: 'acb-e1' },
    0
  );
  if (!res.ok) throw new Error('start failed');
  state = res.nextState;
  return state;
}

function telegraph(state: GameState, remainingMs: number): GameState {
  const enc = state.encounter!;
  enc.telegraphing = true;
  enc.enemyAction = { skillId: 'quake_slam', remainingMs } as typeof enc.enemyAction;
  return state;
}

describe('Auto combat vs boss telegraph (playtest 23cf7873)', () => {
  it('guards when a telegraphed slam will land after Guard resolves', () => {
    const state = telegraph(inFight(), 2500);
    expect(chooseAutoCombatSkill(state)).toBe('guard');
  });

  it('does not guard when already guarded through the slam', () => {
    const state = telegraph(inFight(), 2500);
    state.encounter!.guardedRemainingMs = 3000;
    expect(chooseAutoCombatSkill(state)).not.toBe('guard');
  });

  it('does not guard when Guard cannot resolve before the slam lands', () => {
    const state = telegraph(inFight(), 500);
    expect(chooseAutoCombatSkill(state)).not.toBe('guard');
  });
});
