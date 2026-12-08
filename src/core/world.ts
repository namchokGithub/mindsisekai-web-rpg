import { CONTENT, type AreaId } from './content';
import { reject } from './requirements';
import type { DomainEvent, GameState } from './types';

export function isAreaUnlocked(state: GameState, areaId: AreaId): boolean {
  const area = CONTENT.areas[areaId];
  if (!area) return false;
  return state.character.level >= area.minCharacterLevel;
}

export function selectArea(draft: GameState, areaId: AreaId, nowMs: number): DomainEvent[] {
  const area = CONTENT.areas[areaId];
  if (!area) {
    reject('unknown_target', `unknown area "${areaId}"`);
  }
  if (draft.activity.status !== 'idle' || draft.encounter !== null || draft.dungeon !== null) {
    reject('busy', 'cannot travel while an activity, encounter, or dungeon run is active');
  }
  if (draft.character.level < area.minCharacterLevel) {
    reject(
      'requirement_not_met',
      `${area.name} requires Character Level ${area.minCharacterLevel}`
    );
  }

  draft.world.currentAreaId = areaId;
  if (!draft.world.discoveredAreaIds.includes(areaId)) {
    draft.world.discoveredAreaIds.push(areaId);
  }

  return [
    {
      type: 'AREA_SELECTED',
      areaId,
      timestampMs: nowMs,
    },
  ];
}
