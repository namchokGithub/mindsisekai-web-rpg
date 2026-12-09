import { CONTENT, RULES, type CombatSkillId } from './content';
import { currentStats } from './equipment';
import type { AutoCombatStopRules, DomainEvent, GameState } from './types';

export function setAutoCombat(
  draft: GameState,
  enabled: boolean,
  stopRules: Partial<AutoCombatStopRules> | undefined,
  nowMs: number
): DomainEvent[] {
  if (stopRules) {
    if (stopRules.minHpRatio !== undefined) {
      if (
        !Number.isFinite(stopRules.minHpRatio) ||
        stopRules.minHpRatio < 0 ||
        stopRules.minHpRatio > 1
      ) {
        throw new Error('requirement_not_met: minHpRatio must be between 0 and 1');
      }
      draft.autoCombat.stopRules.minHpRatio = stopRules.minHpRatio;
    }
    if (stopRules.stopOnPendingLoot !== undefined) {
      draft.autoCombat.stopRules.stopOnPendingLoot = stopRules.stopOnPendingLoot;
    }
    if (stopRules.killGoal !== undefined) {
      if (
        stopRules.killGoal !== null &&
        (!Number.isInteger(stopRules.killGoal) || stopRules.killGoal < 1)
      ) {
        throw new Error('requirement_not_met: killGoal must be null or a positive integer');
      }
      draft.autoCombat.stopRules.killGoal = stopRules.killGoal;
    }
  }

  draft.autoCombat.enabled = enabled;
  if (enabled) {
    draft.autoCombat.killsCompleted = 0;
    draft.autoCombat.lastStopReason = null;
  }

  return [
    {
      type: 'SYSTEM_NOTE',
      message: `Auto combat ${enabled ? 'enabled' : 'disabled'}`,
      timestampMs: nowMs,
    },
  ];
}

export function chooseAutoCombatSkill(state: GameState): CombatSkillId {
  const enc = state.encounter;
  const stats = currentStats(state);
  const hpRatio = state.character.currentHp / stats.maxHp;

  // Telegraphed boss skill: Guard if it resolves before the hit and won't already cover it.
  if (
    enc &&
    enc.telegraphing === true &&
    state.cooldowns.guard === 0 &&
    enc.enemyAction.remainingMs >= CONTENT.combatSkills.guard.durationMs &&
    enc.guardedRemainingMs < enc.enemyAction.remainingMs
  ) {
    return 'guard';
  }

  if (
    enc &&
    hpRatio < RULES.autoCombatGuardHpRatio &&
    enc.guardedRemainingMs === 0 &&
    state.cooldowns.guard === 0
  ) {
    return 'guard';
  }
  if (state.cooldowns.slash === 0) {
    return 'slash';
  }
  return 'basic_attack';
}
