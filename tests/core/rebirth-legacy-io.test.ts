import { describe, expect, it } from 'vitest';
import { RULES } from '../../src/core/content';
import { dispatchGameCommand } from '../../src/core/dispatch';
import { createInitialGameState } from '../../src/core/initial-state';
import { computeLegacyBonus } from '../../src/core/legacy';
import { computeStatsForState } from '../../src/core/modifiers';
import { previewRebirth } from '../../src/core/rebirth';
import { exportSaveJson, parseImportedSaveJson } from '../../src/core/save-io';
import v1Fixture from '../migration/fixtures/v1.json';
import v2Fixture from '../migration/fixtures/v2.json';
import v3Fixture from '../migration/fixtures/v3.json';
import v4Fixture from '../migration/fixtures/v4.json';
import v5Fixture from '../migration/fixtures/v5.json';

describe('P4 Core: Legacy, Rebirth Preview, Save I/O & v1–v5 Fixtures', () => {
  it('D3: Legacy curve is strictly bounded (< Bmax) and only boosts gathering speed', () => {
    expect(computeLegacyBonus(0)).toBe(0);
    expect(computeLegacyBonus(1)).toBeCloseTo(0.1, 5);
    expect(computeLegacyBonus(4)).toBeCloseTo(0.25, 5);
    expect(computeLegacyBonus(1000)).toBeLessThan(RULES.legacyBmax);

    const base = createInitialGameState({
      characterName: 'Hero',
      saveId: 'leg-1',
      nowMs: 1000,
      rngSeed: 1,
      originId: 'wanderer',
    });
    const baseStats = computeStatsForState(base);

    const reborn = structuredClone(base);
    reborn.rebirth.count = 4;
    const rebornStats = computeStatsForState(reborn);

    expect(rebornStats.miningSpeed).toBeCloseTo(baseStats.miningSpeed + 0.25, 5);
    expect(rebornStats.woodcuttingSpeed).toBeCloseTo(baseStats.woodcuttingSpeed + 0.25, 5);
    expect(rebornStats.fishingSpeed).toBeCloseTo(baseStats.fishingSpeed + 0.25, 5);
    // Single scope: combat & production stats untouched
    expect(rebornStats.attack).toBe(baseStats.attack);
    expect(rebornStats.armor).toBe(baseStats.armor);
    expect(rebornStats.maxHp).toBe(baseStats.maxHp);
    expect(rebornStats.productionSpeed).toBe(baseStats.productionSpeed);
  });

  it('D1 & D2: previewRebirth never mutates state and matches confirmRebirth output exactly', () => {
    const state = createInitialGameState({
      characterName: 'Hero',
      saveId: 'reb-1',
      nowMs: 1000,
      rngSeed: 99,
      originId: 'human',
    });
    state.character.level = 5;
    state.character.currentHp = 90;
    state.wallet.gold = 250;
    state.records.collection.push('iron_ore');
    state.records.achievements.push('first_gather');
    state.records.lifetimeClaimedAchievements.push('first_gather');

    const snapshotBefore = JSON.stringify(state);
    const preview = previewRebirth(state);
    expect(JSON.stringify(state)).toBe(snapshotBefore);
    expect(preview.eligible).toBe(true);
    expect(preview.nextLifeId).toBe('life-2');
    expect(preview.nextRebirthCount).toBe(1);

    const res = dispatchGameCommand(
      state,
      {
        type: 'CONFIRM_REBIRTH',
        previewRevision: preview.revision,
        originId: 'dwarf',
      },
      5000
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const next = res.nextState;
    expect(next.rebirth.lifeId).toBe(preview.nextLifeId);
    expect(next.rebirth.count).toBe(preview.nextRebirthCount);
    expect(computeLegacyBonus(next.rebirth.count)).toBe(preview.legacyBonusAfter);
    expect(next.revision).toBe(state.revision + 1);
    expect(next.simulationCursor.wallMs).toBeGreaterThanOrEqual(state.simulationCursor.wallMs);
    expect(next.rng.state).toBe(state.rng.state);
    expect(next.character.level).toBe(1);
    expect(next.character.originId).toBe('dwarf');
    expect(next.wallet.gold).toBe(RULES.startingGold);
    expect(next.records.collection).toContain('iron_ore');
    expect(next.records.lifetimeClaimedAchievements).toContain('first_gather');
  });

  it('D6 & D7: save-io migrates every stored fixture (v1..v5) to v6 and rejects tampered/v7 payloads', () => {
    const fixtures = [
      { ver: 1 as const, data: v1Fixture },
      { ver: 2 as const, data: v2Fixture },
      { ver: 3 as const, data: v3Fixture },
      { ver: 4 as const, data: v4Fixture },
      { ver: 5 as const, data: v5Fixture },
    ];
    for (const { ver, data } of fixtures) {
      const res = parseImportedSaveJson(JSON.stringify(data));
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.migratedFrom).toBe(ver);
        expect(res.envelope.schemaVersion).toBe(7);
        expect(res.envelope.state.rebirth.lifeId).toBe('life-1');
        expect(res.envelope.state.rebirth.count).toBe(0);
      }
    }

    // Export & round-trip v6
    const fresh = createInitialGameState({
      characterName: 'ExportHero',
      saveId: 'exp-1',
      nowMs: 1000,
      rngSeed: 7,
    });
    const json = exportSaveJson({
      schemaVersion: 7,
      contentVersion: 1,
      saveId: fresh.saveId,
      revision: fresh.revision,
      savedAtMs: 1000,
      state: fresh,
    });
    const roundTrip = parseImportedSaveJson(json);
    expect(roundTrip.ok).toBe(true);
    if (roundTrip.ok) {
      expect(roundTrip.migratedFrom).toBeNull();
      expect(roundTrip.envelope.state.character.name).toBe('ExportHero');
    }

    // Reject invalid JSON, tampered invariants, and future v7
    expect(parseImportedSaveJson('{bad json').ok).toBe(false);
    const future = JSON.parse(json);
    future.schemaVersion = 8;
    const futureRes = parseImportedSaveJson(JSON.stringify(future));
    expect(futureRes.ok).toBe(false);
    if (!futureRes.ok) expect(futureRes.reason).toContain('8');

    const tampered = JSON.parse(json);
    tampered.state.wallet.gold = -100;
    expect(parseImportedSaveJson(JSON.stringify(tampered)).ok).toBe(false);
  });
});
