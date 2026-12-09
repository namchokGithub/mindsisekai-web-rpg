import { describe, expect, it } from 'vitest';
import { CONTENT, RULES } from '../../src/core/content';
import { createInitialGameState } from '../../src/core/initial-state';

describe('P0-01 Foundation (v2 re-baselined)', () => {
  it('creates canonical initial v2 state with trimmed name, fixed origin, empty inventory, and full nodes', () => {
    const state = createInitialGameState({
      characterName: '  Aria  ',
      saveId: 'save-001',
      nowMs: 1000,
      rngSeed: 1,
    });
    expect(state.schemaVersion).toBe(7);
    expect(state.saveId).toBe('save-001');
    expect(state.revision).toBe(0);
    expect(state.character.name).toBe('Aria');
    expect(state.character.originId).toBe(RULES.originId);
    expect(state.character.level).toBe(1);
    expect(state.character.exp).toBe(0);
    expect(state.character.currentHp).toBe(50);
    expect(state.skills.mining).toEqual({ level: 1, exp: 0 });
    expect(state.inventory.slots).toEqual([null, null, null, null, null, null, null, null]);
    expect(state.nodes.starter_ore_vein.charges).toBe(CONTENT.nodes.starter_ore_vein.maxCharges);
    expect(state.nodes.starter_ore_vein.respawnRemainingMs).toBe(0);
    expect(state.activity.status).toBe('idle');
    expect(state.activity.elapsedMs).toBe(0);
    expect(state.recentActionIds).toEqual([]);
    expect(state.nextEventSeq).toBe(1);
  });

  it('rejects empty character name', () => {
    expect(() =>
      createInitialGameState({ characterName: '   ', saveId: 'save-001', nowMs: 1000 })
    ).toThrow(/characterName/i);
  });
});
