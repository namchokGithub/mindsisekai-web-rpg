import { CONTENT, RULES, type OriginId } from './content';
import { computeLegacyBonus } from './legacy';
import { computeCharacterStats } from './modifiers';
import { reject } from './requirements';
import type { DomainEvent, GameState, RebirthPreview } from './types';

// Only selectable origins; legacy `wanderer` exists for migrated P0–P2 saves only (P3 D1).
const REBIRTH_ORIGINS = (Object.keys(CONTENT.origins) as OriginId[]).filter(
  (id) => CONTENT.origins[id].selectable
);

export function previewRebirth(state: GameState): RebirthPreview {
  const reasons: string[] = [];
  const meetsMilestone =
    state.character.level >= RULES.rebirthMinCharacterLevel ||
    state.rebirth.bossClearedThisLife === true;

  if (!meetsMilestone) {
    reasons.push(
      `Requires Character Level ${RULES.rebirthMinCharacterLevel} or defeating the Ancient Guardian in this life`
    );
  }
  if (state.encounter !== null || state.dungeon !== null) {
    reasons.push('Finish or retreat from active combat/dungeon before Rebirth');
  }

  const nextRebirthCount = state.rebirth.count + 1;
  const nextLifeId = `life-${nextRebirthCount + 1}`;
  const legacyBonusBefore = computeLegacyBonus(state.rebirth.count);
  const legacyBonusAfter = computeLegacyBonus(nextRebirthCount);

  return {
    eligible: reasons.length === 0,
    reasons,
    revision: state.revision,
    currentLifeId: state.rebirth.lifeId,
    nextLifeId,
    nextRebirthCount,
    legacyBonusBefore,
    legacyBonusAfter,
    hasPendingLoot: state.pendingLoot !== null && state.pendingLoot.entries.length > 0,
    origins: [...REBIRTH_ORIGINS],
    keep: [
      'Save ID, Revision, Simulation Cursor & RNG Stream',
      `Rebirth Count (${state.rebirth.count} → ${nextRebirthCount}) & Gathering Speed Legacy (+${(legacyBonusAfter * 100).toFixed(1)}%)`,
      'Bestiary, Item Collection & Lifetime Achievements',
      `Bag Size (${state.inventory.slots.length} slots, emptied)`,
    ],
    lose: [
      'Character Level, EXP, Class & Skill Tree',
      'All 9 Skill Levels & EXP',
      'Bag Contents, Equipment, Gold (reset to 20g) & Pending Loot',
      'Home Storage, Forge Level, Farm Plots, Areas & Quests',
    ],
  };
}

export function confirmRebirth(
  draft: GameState,
  params: {
    previewRevision: number;
    originId: OriginId;
    confirmDiscardPendingLoot?: boolean;
  },
  nowMs: number
): DomainEvent[] {
  // Review Focus #1: reject stale preview without resetting anything
  if (params.previewRevision !== draft.revision) {
    reject(
      'requirement_not_met',
      `stale rebirth preview (expected revision ${draft.revision}, got ${params.previewRevision})`
    );
  }

  const preview = previewRebirth(draft);
  if (!preview.eligible) {
    reject('requirement_not_met', preview.reasons.join('; '));
  }

  if (!REBIRTH_ORIGINS.includes(params.originId)) {
    reject('unknown_target', `unknown origin "${String(params.originId)}"`);
  }

  // Review Focus #5: pending loot requires explicit discard confirmation
  if (preview.hasPendingLoot && !params.confirmDiscardPendingLoot) {
    reject(
      'pending_loot_unclaimed',
      'pending loot must be claimed or explicitly confirmed for discard before Rebirth'
    );
  }

  const previousLifeId = draft.rebirth.lifeId;
  const nextCount = preview.nextRebirthCount;
  const nextLifeId = preview.nextLifeId;

  draft.rebirth.history.push({
    lifeId: previousLifeId,
    originId: draft.character.originId,
    endedAtMs: nowMs,
    characterLevel: draft.character.level,
    bossCleared: draft.rebirth.bossClearedThisLife === true,
  });
  draft.rebirth.count = nextCount;
  draft.rebirth.bossClearedThisLife = false;
  draft.rebirth.lifeId = nextLifeId;

  // Reset per-life character state with chosen origin
  const freshStats = computeCharacterStats(1, [], {
    originId: params.originId,
    rebirthCount: nextCount,
  });
  draft.character = {
    name: draft.character.name,
    originId: params.originId,
    classId: 'unclassified',
    level: 1,
    exp: 0,
    currentHp: freshStats.maxHp,
  };

  draft.skills = {
    mining: { level: 1, exp: 0 },
    woodcutting: { level: 1, exp: 0 },
    fishing: { level: 1, exp: 0 },
    farming: { level: 1, exp: 0 },
    smithing: { level: 1, exp: 0 },
    crafting: { level: 1, exp: 0 },
    cooking: { level: 1, exp: 0 },
    alchemy: { level: 1, exp: 0 },
    combat: { level: 1, exp: 0 },
  };
  draft.skillTree = { allocatedNodeIds: ['root'] };
  // Bag upgrades persist across lives: keep the slot count, empty the contents.
  draft.inventory = {
    slots: Array.from({ length: draft.inventory.slots.length }, () => null),
  };
  draft.equipment = { weapon: null, pickaxe: null, axe: null };
  draft.home = {
    storage: {
      slots: Array.from({ length: RULES.homeStorageSlotCount }, () => null),
    },
    forgeLevel: 1,
    plots: Array.from({ length: RULES.farmPlotCount }, (_, i) => ({
      plotId: i,
      status: 'empty' as const,
      cropId: null,
      growthRemainingMs: 0,
    })),
  };
  draft.worldTime = { elapsedMs: 0 };
  draft.wallet = { gold: RULES.startingGold };
  draft.world = {
    currentAreaId: 'starting_home',
    discoveredAreaIds: ['starting_home', 'whispering_forest'],
  };
  draft.dungeon = null;
  draft.quests = {
    q_first_tools: { status: 'active', progress: 0 },
    q_first_harvest: { status: 'active', progress: 0 },
    q_first_victory: { status: 'active', progress: 0 },
  };
  draft.nodes = {
    starter_ore_vein: {
      charges: CONTENT.nodes.starter_ore_vein.maxCharges,
      respawnRemainingMs: 0,
    },
    starter_oak_tree: {
      charges: CONTENT.nodes.starter_oak_tree.maxCharges,
      respawnRemainingMs: 0,
    },
    starter_pond: {
      charges: CONTENT.nodes.starter_pond.maxCharges,
      respawnRemainingMs: 0,
    },
  };
  draft.activity = {
    status: 'idle',
    kind: null,
    targetId: null,
    actionId: null,
    repeat: 'once',
    cycleIndex: 0,
    elapsedMs: 0,
    durationMs: 0,
    lastStopReason: null,
  };
  draft.encounter = null;
  draft.cooldowns = { basic_attack: 0, slash: 0, guard: 0 };
  draft.pendingLoot = null;
  draft.queue = {
    entries: [],
    offlineAllowed: draft.queue.offlineAllowed,
    blockedReason: null,
  };
  draft.autoCombat = {
    enabled: false,
    stopRules: { ...draft.autoCombat.stopRules },
    killsCompleted: 0,
    lastStopReason: null,
  };
  draft.reconciliation = null;

  return [
    {
      type: 'REBIRTH_COMPLETED',
      previousLifeId,
      newLifeId: nextLifeId,
      rebirthCount: nextCount,
      originId: params.originId,
      legacyBonus: preview.legacyBonusAfter,
      timestampMs: nowMs,
    },
  ];
}
