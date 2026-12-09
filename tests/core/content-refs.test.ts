import { describe, expect, it } from 'vitest';
import {
  applyContentMigrations,
  validateStateContentRefs,
  type ContentMigrationStep,
} from '../../src/core/content-refs';
import { createInitialGameState } from '../../src/core/initial-state';
import { parseSaveEnvelope } from '../../src/core/migration';
import { exportSaveJson, parseImportedSaveJson } from '../../src/core/save-io';
import type { GameState, SaveEnvelope } from '../../src/core/types';
import v1Fixture from '../migration/fixtures/v1.json';
import v2Fixture from '../migration/fixtures/v2.json';
import v3Fixture from '../migration/fixtures/v3.json';
import v4Fixture from '../migration/fixtures/v4.json';
import v5Fixture from '../migration/fixtures/v5.json';
import v6Fixture from '../migration/fixtures/v6.json';

function fresh(): GameState {
  return createInitialGameState({ characterName: 'Ref', saveId: 'ref-1', nowMs: 1000, rngSeed: 5 });
}

function envelopeOf(state: GameState, contentVersion = 1): SaveEnvelope {
  return {
    schemaVersion: 7,
    contentVersion,
    saveId: state.saveId,
    revision: state.revision,
    savedAtMs: 1000,
    state,
  };
}

function withGhostItem(): GameState {
  const state = fresh();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state.inventory.slots[3] = { kind: 'stack', itemId: 'ghost_item' as any, quantity: 2 };
  return state;
}

const renameGhost: ContentMigrationStep = {
  from: 0,
  to: 1,
  apply(state) {
    for (const slot of state.inventory.slots) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (slot && (slot.itemId as any) === 'ghost_item') slot.itemId = 'iron_ore';
    }
  },
};

describe('Hardening Task 3: Content Version & Reference Validation', () => {
  it('validateStateContentRefs returns [] for a fresh game and for every migrated fixture', () => {
    expect(validateStateContentRefs(fresh())).toEqual([]);
    for (const data of [v1Fixture, v2Fixture, v3Fixture, v4Fixture, v5Fixture, v6Fixture]) {
      const parsed = parseSaveEnvelope(structuredClone(data));
      expect(parsed).not.toBeNull();
      expect(validateStateContentRefs(parsed!.envelope.state)).toEqual([]);
    }
  });

  it('reports an unknown item in bag slot 3 with its path', () => {
    expect(validateStateContentRefs(withGhostItem())).toEqual(['inventory.slots[3]: ghost_item']);
  });

  it('reports unknown node, enemy, area and achievement references', () => {
    const state = fresh();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const anyState = state as any;
    anyState.nodes.ghost_node = { charges: 1, respawnRemainingMs: 0 };
    anyState.world.currentAreaId = 'ghost_area';
    anyState.records.achievements = ['ghost_achievement'];
    anyState.records.bestiary = { ghost_enemy: { discovered: true, defeated: 0 } };
    expect(validateStateContentRefs(state)).toEqual(
      expect.arrayContaining([
        'nodes: ghost_node',
        'world.currentAreaId: ghost_area',
        'records.achievements[0]: ghost_achievement',
        'records.bestiary: ghost_enemy',
      ])
    );
  });

  it('parseSaveEnvelope rejects a save with an unknown item and no content step', () => {
    expect(parseSaveEnvelope(envelopeOf(withGhostItem()))).toBeNull();
  });

  it('a registered step renaming ghost_item -> iron_ore loads the save with contentMigratedFrom 0', () => {
    const parsed = parseSaveEnvelope(envelopeOf(withGhostItem(), 0), { contentSteps: [renameGhost] });
    expect(parsed).not.toBeNull();
    expect(parsed!.contentMigratedFrom).toBe(0);
    expect(parsed!.migratedFrom).toBeNull();
    expect(parsed!.envelope.contentVersion).toBe(1);
    expect(parsed!.envelope.state.inventory.slots[3]).toEqual({ kind: 'stack', itemId: 'iron_ore', quantity: 2 });
  });

  it('applyContentMigrations throws when a step is missing', () => {
    expect(() => applyContentMigrations(fresh(), 0, [])).toThrow(/content migration/);
  });

  it('rejects a future contentVersion', () => {
    expect(parseSaveEnvelope(envelopeOf(fresh(), 2))).toBeNull();
  });

  it('import of a save with an unknown item returns ok:false naming the missing id', () => {
    const res = parseImportedSaveJson(exportSaveJson(envelopeOf(withGhostItem())));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain('ghost_item');
  });
});
