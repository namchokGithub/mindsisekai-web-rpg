import { describe, expect, it } from 'vitest';
import { migrateV1ToV2, parseSaveEnvelope } from '../../src/core/migration';
import type { SaveEnvelopeV1 } from '../../src/core/types';
import v1Fixture from '../migration/fixtures/v1.json';
import v2Fixture from '../migration/fixtures/v2.json';
import v3Fixture from '../migration/fixtures/v3.json';
import v4Fixture from '../migration/fixtures/v4.json';
import v5Fixture from '../migration/fixtures/v5.json';
import v6Fixture from '../migration/fixtures/v6.json';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function loadV6(): any {
  return structuredClone(v6Fixture);
}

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

  it('parseSaveEnvelope chains v1 -> ... -> v7 and rejects schemaVersion 8', () => {
    const v1 = makeV1Envelope();
    const parsedV1 = parseSaveEnvelope(v1);
    expect(parsedV1?.migratedFrom).toBe(1);
    expect(parsedV1?.envelope.schemaVersion).toBe(7);

    const v2 = migrateV1ToV2(v1);
    const parsedV2 = parseSaveEnvelope(v2);
    expect(parsedV2?.migratedFrom).toBe(2);
    expect(parsedV2?.envelope.schemaVersion).toBe(7);

    const parsedV7 = parseSaveEnvelope(parsedV1?.envelope);
    expect(parsedV7?.migratedFrom).toBeNull();

    const v8 = { ...parsedV1?.envelope, schemaVersion: 8 };
    expect(parseSaveEnvelope(v8)).toBeNull();
  });
});

describe('Hardening Task 1: Save Migration v6 -> v7', () => {
  it('migrates the v6 fixture to v7 with bounded session ids', () => {
    const parsed = parseSaveEnvelope(loadV6())!;
    expect(parsed.migratedFrom).toBe(6);
    expect(parsed.contentMigratedFrom).toBeNull();
    expect(parsed.envelope.schemaVersion).toBe(7);
    expect(parsed.envelope.contentVersion).toBe(1);
    expect(parsed.envelope.state.schemaVersion).toBe(7);
    expect(parsed.envelope.state.nextEventSeq).toBe(1);
    expect(parsed.envelope.state.recentActionIds).toEqual([
      'fx-mine-1',
      'fx-mine-2',
      'fx-smelt-1',
      'fx-enc-1',
      'fx-oak',
    ]);
    expect('completedActionIds' in parsed.envelope.state).toBe(false);
  });

  it('keeps only the last 256 unique session ids', () => {
    const v6 = loadV6();
    v6.state.completedActionIds = Array.from({ length: 300 }, (_, i) => `s${i}:0`);
    expect(parseSaveEnvelope(v6)!.envelope.state.recentActionIds).toEqual(
      Array.from({ length: 256 }, (_, i) => `s${i + 44}`)
    );
  });

  it('every stored fixture v1..v6 reaches v7', () => {
    const fixtures = [v1Fixture, v2Fixture, v3Fixture, v4Fixture, v5Fixture, v6Fixture];
    fixtures.forEach((data, index) => {
      const parsed = parseSaveEnvelope(structuredClone(data));
      expect(parsed?.migratedFrom).toBe(index + 1);
      expect(parsed?.envelope.schemaVersion).toBe(7);
      expect(parsed?.envelope.contentVersion).toBe(1);
    });
  });

  it('rejects schemaVersion 8', () => {
    expect(parseSaveEnvelope({ ...loadV6(), schemaVersion: 8 })).toBeNull();
  });
});

describe('Hardening Task 6 finding: v6 -> v7 pauses running work', () => {
  it('a running v6 activity loads paused with lifecycle_paused and exact progress', () => {
    const v6 = loadV6();
    expect(v6.state.activity.status).toBe('running');
    const state = parseSaveEnvelope(v6)!.envelope.state;
    expect(state.activity.status).toBe('paused');
    expect(state.activity.lastStopReason).toBe('lifecycle_paused');
    expect(state.activity.elapsedMs).toBe(1000);
    expect(state.activity.cycleIndex).toBe(2);
  });
});
