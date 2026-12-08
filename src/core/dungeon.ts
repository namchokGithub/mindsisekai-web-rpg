import { endEncounter, startEncounter } from './combat';
import { CONTENT, type DungeonId } from './content';
import { assertCanStartRewardActivity, reject } from './requirements';
import type { DomainEvent, GameState } from './types';

export function startDungeon(
  draft: GameState,
  dungeonId: DungeonId,
  runId: string,
  nowMs: number
): DomainEvent[] {
  const trimmedRunId = runId.trim();
  if (trimmedRunId.length === 0) {
    reject('requirement_not_met', 'runId must be a non-empty string');
  }
  const dungeonDef = CONTENT.dungeons[dungeonId];
  if (!dungeonDef) {
    reject('unknown_target', `unknown dungeon "${String(dungeonId)}"`);
  }

  assertCanStartRewardActivity(draft);

  if (draft.character.level < dungeonDef.minCharacterLevel) {
    reject(
      'requirement_not_met',
      `${dungeonDef.name} requires Character Level ${dungeonDef.minCharacterLevel}`
    );
  }
  if (draft.world.currentAreaId !== dungeonDef.areaId) {
    const areaName = CONTENT.areas[dungeonDef.areaId].name;
    reject('requirement_not_met', `must travel to ${areaName} before entering ${dungeonDef.name}`);
  }

  draft.dungeon = {
    dungeonId,
    runId: trimmedRunId,
    stageIndex: 0,
    awaitingContinue: false,
  };

  const firstEnemy = dungeonDef.stages[0];
  if (!firstEnemy) {
    reject('unknown_target', `dungeon "${dungeonId}" has no stages`);
  }
  const encEvents = startEncounter(draft, firstEnemy, `${trimmedRunId}:s0`, nowMs, {
    allowDuringDungeon: true,
  });

  return [
    {
      type: 'DUNGEON_STARTED',
      dungeonId,
      runId: trimmedRunId,
      timestampMs: nowMs,
    },
    ...encEvents,
  ];
}

export function continueDungeon(draft: GameState, nowMs: number): DomainEvent[] {
  if (draft.dungeon === null || !draft.dungeon.awaitingContinue) {
    reject('requirement_not_met', 'no dungeon run is waiting to continue');
  }
  if (draft.pendingLoot !== null && draft.pendingLoot.entries.length > 0) {
    reject('pending_loot_unclaimed', 'claim or discard pending loot before continuing dungeon');
  }
  if (draft.encounter !== null || draft.activity.status !== 'idle') {
    reject('busy', 'cannot continue dungeon while another activity or encounter is active');
  }

  const dungeonDef = CONTENT.dungeons[draft.dungeon.dungeonId];
  const nextStageIndex = draft.dungeon.stageIndex + 1;
  const nextEnemy = dungeonDef.stages[nextStageIndex];
  if (!nextEnemy) {
    reject('requirement_not_met', 'dungeon has no remaining stages');
  }

  draft.dungeon.stageIndex = nextStageIndex;
  draft.dungeon.awaitingContinue = false;

  const encEvents = startEncounter(
    draft,
    nextEnemy,
    `${draft.dungeon.runId}:s${nextStageIndex}`,
    nowMs,
    { allowDuringDungeon: true }
  );

  return [
    {
      type: 'DUNGEON_STAGE_ADVANCED',
      dungeonId: draft.dungeon.dungeonId,
      stageIndex: nextStageIndex,
      timestampMs: nowMs,
    },
    ...encEvents,
  ];
}

export function abandonDungeon(draft: GameState, nowMs: number): DomainEvent[] {
  if (draft.dungeon === null) {
    reject('requirement_not_met', 'no active dungeon run to abandon');
  }
  if (draft.encounter !== null) {
    return endEncounter(draft, 'retreat', nowMs);
  }
  const ended = draft.dungeon;
  draft.dungeon = null;
  return [
    {
      type: 'DUNGEON_ABANDONED',
      dungeonId: ended.dungeonId,
      runId: ended.runId,
      timestampMs: nowMs,
    },
  ];
}
