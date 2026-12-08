import { describe, expect, it } from 'vitest';
import { migrateV1ToV2, parseSaveEnvelope } from '../../src/core/migration';
import type { SaveEnvelopeV1 } from '../../src/core/types';

function makeV1Envelope(overrides?: Partial<SaveEnvelopeV1['state']>): SaveEnvelopeV1 {
  return {
    schemaVersion: 1,
    saveId: 'p0-save-42',
    revision: 7,
    savedAtMs: 9000,
    state: {
      schemaVersion: 1,
      saveId: 'p0-save-42',
      revision: 7,
      createdAtMs: 1000,
      lastUpdatedAtMs: 9000,
      character: {
        name: 'Aria',
        originId: 'wanderer',
        level: 2,
        exp: 15,
      },
      skills: {
        mining: {
          level: 2,
          exp: 0,
        },
      },
      inventory: {
        slots: [{ itemId: 'iron_ore', quantity: 6 }, null],
      },
      miningNode: {
        nodeId: 'starter_ore_vein',
        charges: 1,
        respawnRemainingMs: 0,
      },
      activity: {
        status: 'running',
        actionId: 'mine-7',
        elapsedMs: 2400,
        lastStopReason: null,
      },
      completedActionIds: ['mine-1', 'mine-2'],
      ...overrides,
    },
  };
}

describe('P1 Task 5: Save Migration v1 -> v2', () => {
  it('migrates a mid-progress P0 save to paused gather with exact elapsedMs', () => {
    const v1 = makeV1Envelope();
    const migrated = migrateV1ToV2(v1);

    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.saveId).toBe('p0-save-42');
    expect(migrated.revision).toBe(7);
    expect(migrated.state.character).toMatchObject({
      name: 'Aria',
      originId: 'wanderer',
      level: 2,
      exp: 15,
      currentHp: 60,
    });
    expect(migrated.state.skills.mining).toEqual({ level: 2, exp: 0 });
    expect(migrated.state.skills.woodcutting).toEqual({ level: 1, exp: 0 });
    expect(migrated.state.inventory.slots).toHaveLength(8);
    expect(migrated.state.inventory.slots[0]).toEqual({
      kind: 'stack',
      itemId: 'iron_ore',
      quantity: 6,
    });
    expect(migrated.state.nodes.starter_ore_vein).toEqual({ charges: 1, respawnRemainingMs: 0 });
    expect(migrated.state.nodes.starter_oak_tree).toEqual({ charges: 3, respawnRemainingMs: 0 });
    expect(migrated.state.activity).toEqual({
      status: 'paused',
      kind: 'gather',
      targetId: 'starter_ore_vein',
      actionId: 'mine-7',
      elapsedMs: 2400,
      durationMs: 5000,
      lastStopReason: 'lifecycle_paused',
    });
    expect(migrated.state.completedActionIds).toEqual(['mine-1', 'mine-2']);
  });

  it('migration is deterministic (two runs deep-equal with identical rng.state)', () => {
    const v1 = makeV1Envelope();
    const a = migrateV1ToV2(v1);
    const b = migrateV1ToV2(v1);
    expect(a).toEqual(b);
    expect(a.state.rng.algorithm).toBe('mulberry32');
  });

  it('P0 capped character L3 keeps level and gets currentHp 70', () => {
    const v1 = makeV1Envelope({
      character: { name: 'Aria', originId: 'wanderer', level: 3, exp: 0 },
    });
    const migrated = migrateV1ToV2(v1);
    expect(migrated.state.character.level).toBe(3);
    expect(migrated.state.character.currentHp).toBe(70);
  });

  it('parseSaveEnvelope chains v1 -> v2 -> v3, migrates v2 -> v3, and rejects schemaVersion 4', () => {
    const v1 = makeV1Envelope();
    const parsedV1 = parseSaveEnvelope(v1);
    expect(parsedV1?.migratedFrom).toBe(1);
    expect(parsedV1?.envelope.schemaVersion).toBe(3);

    const v2 = migrateV1ToV2(v1);
    const parsedV2 = parseSaveEnvelope(v2);
    expect(parsedV2?.migratedFrom).toBe(2);
    expect(parsedV2?.envelope.schemaVersion).toBe(3);

    const parsedV3 = parseSaveEnvelope(parsedV1?.envelope);
    expect(parsedV3?.migratedFrom).toBeNull();

    const v4 = { ...parsedV1?.envelope, schemaVersion: 4 };
    expect(parseSaveEnvelope(v4)).toBeNull();
  });
});
