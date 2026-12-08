import { RULES } from './content';
import { applyItemDelta, canApplyItemDelta, countItem } from './inventory';
import { applyExpGain, CHARACTER_THRESHOLDS, PROFICIENCY_THRESHOLDS } from './progression';
import { assertCanStartRewardActivity, reject } from './requirements';
import type { DayPhase, DomainEvent, GameState } from './types';

const PHASES: readonly DayPhase[] = ['Dawn', 'Day', 'Dusk', 'Night'];

export function getDayPhase(worldTimeElapsedMs: number): DayPhase {
  const index = Math.floor(worldTimeElapsedMs / RULES.worldPhaseDurationMs) % PHASES.length;
  return PHASES[index] ?? 'Dawn';
}

export function tickWorldTimeAndPlots(
  draft: GameState,
  deltaMs: number,
  nowMs: number
): DomainEvent[] {
  if (deltaMs <= 0) return [];
  draft.worldTime.elapsedMs += deltaMs;

  const events: DomainEvent[] = [];
  for (const plot of draft.home.plots) {
    if (plot.status === 'growing' && plot.growthRemainingMs > 0) {
      const next = Math.max(0, plot.growthRemainingMs - deltaMs);
      plot.growthRemainingMs = next;
      if (next === 0) {
        plot.status = 'ready';
        events.push({
          type: 'PLOT_READY',
          plotId: plot.plotId,
          cropId: plot.cropId ?? 'wheat',
          timestampMs: nowMs,
        });
      }
    }
  }
  return events;
}

export function plantSeed(draft: GameState, plotId: number, nowMs: number): DomainEvent[] {
  const plot = draft.home.plots.find((p) => p.plotId === plotId);
  if (!plot) {
    reject('unknown_target', `unknown farm plot ${plotId}`);
  }
  if (plot.status !== 'empty') {
    reject('requirement_not_met', `farm plot ${plotId} is not empty`);
  }
  if (countItem(draft.inventory, 'wheat_seed') < 1) {
    reject('missing_inputs', 'need 1 Wheat Seed in bag to plant');
  }

  applyItemDelta(draft.inventory, [{ itemId: 'wheat_seed', quantity: 1 }], []);
  plot.status = 'growing';
  plot.cropId = 'wheat';
  plot.growthRemainingMs = RULES.wheatGrowthMs;

  return [{ type: 'PLOT_PLANTED', plotId, cropId: 'wheat', timestampMs: nowMs }];
}

function parsePlotId(targetId: string | null): number {
  if (!targetId) return -1;
  const match = /^plot-([0-9]+)$/.exec(targetId);
  return match ? Number(match[1]) : -1;
}

export function revalidateHarvest(draft: GameState): void {
  const plotId = parsePlotId(draft.activity.targetId);
  const plot = draft.home.plots.find((p) => p.plotId === plotId);
  if (!plot || plot.status !== 'ready') {
    reject('requirement_not_met', `farm plot ${plotId} is not ready to harvest`);
  }
  if (!canApplyItemDelta(draft.inventory, [], [{ itemId: 'wheat', quantity: RULES.harvestYieldQty }])) {
    reject('inventory_full', 'insufficient inventory space to harvest crop');
  }
}

export function startHarvest(
  draft: GameState,
  plotId: number,
  actionId: string,
  nowMs: number
): DomainEvent[] {
  const trimmedId = actionId.trim();
  if (trimmedId.length === 0) {
    reject('requirement_not_met', 'actionId must be non-empty');
  }
  if (draft.completedActionIds.includes(trimmedId)) {
    reject('duplicate_action', `actionId "${trimmedId}" was already completed`);
  }
  assertCanStartRewardActivity(draft);

  const plot = draft.home.plots.find((p) => p.plotId === plotId);
  if (!plot) {
    reject('unknown_target', `unknown farm plot ${plotId}`);
  }
  if (plot.status !== 'ready') {
    reject('requirement_not_met', `farm plot ${plotId} is not ready to harvest`);
  }
  if (!canApplyItemDelta(draft.inventory, [], [{ itemId: 'wheat', quantity: RULES.harvestYieldQty }])) {
    reject('inventory_full', 'bag is full; plot remains ready');
  }

  draft.activity = {
    status: 'running',
    kind: 'harvest',
    targetId: `plot-${plotId}`,
    actionId: trimmedId,
    repeat: 'once',
    cycleIndex: 0,
    elapsedMs: 0,
    durationMs: RULES.harvestDurationMs,
    lastStopReason: null,
  };

  return [
    {
      type: 'ACTIVITY_STARTED',
      kind: 'harvest',
      targetId: `plot-${plotId}`,
      actionId: trimmedId,
      durationMs: RULES.harvestDurationMs,
      timestampMs: nowMs,
    },
  ];
}

export function completeHarvest(draft: GameState, nowMs: number): DomainEvent[] {
  const actionId = draft.activity.actionId!;
  const plotId = parsePlotId(draft.activity.targetId);
  const plot = draft.home.plots.find((p) => p.plotId === plotId);

  if (draft.completedActionIds.includes(actionId)) {
    reject('duplicate_action', `actionId "${actionId}" was already completed`);
  }

  if (!plot || plot.status !== 'ready') {
    draft.activity = {
      status: 'idle',
      kind: null,
      targetId: null,
      actionId: null,
      repeat: 'once',
      cycleIndex: 0,
      elapsedMs: 0,
      durationMs: 0,
      lastStopReason: 'user_stopped',
    };
    return [{ type: 'ACTIVITY_STOPPED', actionId, reason: 'user_stopped', timestampMs: nowMs }];
  }

  if (!canApplyItemDelta(draft.inventory, [], [{ itemId: 'wheat', quantity: RULES.harvestYieldQty }])) {
    // Bag full keeps plot Ready without consuming crop or awarding EXP (Review Focus #3)
    draft.activity = {
      status: 'idle',
      kind: null,
      targetId: null,
      actionId: null,
      repeat: 'once',
      cycleIndex: 0,
      elapsedMs: 0,
      durationMs: 0,
      lastStopReason: 'inventory_full',
    };
    return [{ type: 'ACTIVITY_STOPPED', actionId, reason: 'inventory_full', timestampMs: nowMs }];
  }

  applyItemDelta(draft.inventory, [], [{ itemId: 'wheat', quantity: RULES.harvestYieldQty }]);
  plot.status = 'empty';
  plot.cropId = null;
  plot.growthRemainingMs = 0;

  const charLevelUps = applyExpGain(draft.character, RULES.harvestCharExp, CHARACTER_THRESHOLDS);
  const farmLevelUps = applyExpGain(draft.skills.farming, RULES.harvestFarmingExp, PROFICIENCY_THRESHOLDS);

  draft.completedActionIds.push(actionId);
  draft.activity = {
    status: 'idle',
    kind: null,
    targetId: null,
    actionId: null,
    repeat: 'once',
    cycleIndex: 0,
    elapsedMs: 0,
    durationMs: 0,
    lastStopReason: 'completed',
  };

  const events: DomainEvent[] = [
    {
      type: 'ACTIVITY_COMPLETED',
      kind: 'harvest',
      targetId: `plot-${plotId}`,
      actionId,
      itemsGained: [{ itemId: 'wheat', quantity: RULES.harvestYieldQty }],
      itemsConsumed: [],
      characterExp: RULES.harvestCharExp,
      skill: 'farming',
      skillExp: RULES.harvestFarmingExp,
      timestampMs: nowMs,
    },
  ];
  for (const newLevel of charLevelUps) {
    events.push({ type: 'LEVEL_UP', track: 'character', newLevel, timestampMs: nowMs });
  }
  for (const newLevel of farmLevelUps) {
    events.push({ type: 'LEVEL_UP', track: 'farming', newLevel, timestampMs: nowMs });
  }
  return events;
}
