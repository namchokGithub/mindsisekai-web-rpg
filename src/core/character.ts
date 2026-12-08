import { CONTENT, type ClassId } from './content';
import { computeStatsForState } from './modifiers';
import { reject } from './requirements';
import type { DomainEvent, GameState } from './types';

export function selectClass(draft: GameState, classId: ClassId, nowMs: number): DomainEvent[] {
  if (draft.activity.status !== 'idle' || draft.encounter !== null) {
    reject('busy', 'cannot change class while an activity or encounter is active or paused');
  }
  const def = CONTENT.classes[classId];
  if (!def || classId === 'unclassified') {
    reject('unknown_target', `invalid class "${String(classId)}"`);
  }
  if (draft.character.level < def.minCharacterLevel) {
    reject(
      'requirement_not_met',
      `${def.name} requires Character Level ${def.minCharacterLevel}`
    );
  }

  draft.character.classId = classId;
  const stats = computeStatsForState(draft);
  draft.character.currentHp = Math.min(draft.character.currentHp, stats.maxHp);

  return [
    {
      type: 'CLASS_SELECTED',
      classId,
      timestampMs: nowMs,
    },
  ];
}
