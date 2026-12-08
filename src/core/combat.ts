import { chooseAutoCombatSkill } from './auto-combat';
import { computeDamage } from './combat-math';
import { CONTENT, RULES, type CombatSkillId, type EnemyId, type ItemQty } from './content';
import { currentStats } from './equipment';
import { applyExpGain, CHARACTER_THRESHOLDS, PROFICIENCY_THRESHOLDS } from './progression';
import { assertCanStartRewardActivity, reject } from './requirements';
import { deliverVictoryItems, resolveRewardTable } from './rewards';
import type { DomainEvent, EncounterState, GameState } from './types';

function pickNextEnemyAction(
  enemyId: EnemyId,
  enemyCooldownMs: number
): EncounterState['enemyAction'] {
  const def = CONTENT.enemies[enemyId];
  if (def.special && enemyCooldownMs === 0) {
    return { skillId: def.special.id, remainingMs: def.attackIntervalMs };
  }
  return { skillId: 'enemy_attack', remainingMs: def.attackIntervalMs };
}

function tickPlayerCooldowns(draft: GameState, deltaMs: number): void {
  draft.cooldowns.basic_attack = Math.max(0, draft.cooldowns.basic_attack - deltaMs);
  draft.cooldowns.slash = Math.max(0, draft.cooldowns.slash - deltaMs);
  draft.cooldowns.guard = Math.max(0, draft.cooldowns.guard - deltaMs);
}

export function startEncounter(
  draft: GameState,
  enemyId: EnemyId,
  encounterId: string,
  nowMs: number
): DomainEvent[] {
  const trimmedId = encounterId.trim();
  if (trimmedId.length === 0) {
    reject('requirement_not_met', 'encounterId must be a non-empty string');
  }
  if (draft.completedActionIds.includes(trimmedId)) {
    reject('duplicate_action', `encounterId "${trimmedId}" was already completed`);
  }

  assertCanStartRewardActivity(draft);

  const def = CONTENT.enemies[enemyId];
  if (!def) {
    reject('unknown_target', `unknown enemy "${String(enemyId)}"`);
  }

  draft.encounter = {
    encounterId: trimmedId,
    enemyId,
    status: 'running',
    enemyHp: def.maxHp,
    playerAction: null,
    enemyAction: pickNextEnemyAction(enemyId, 0),
    enemyCooldownMs: 0,
    guardedRemainingMs: 0,
  };

  return [
    {
      type: 'ENCOUNTER_STARTED',
      encounterId: trimmedId,
      enemyId,
      timestampMs: nowMs,
    },
  ];
}

export function useCombatSkill(
  draft: GameState,
  skillId: CombatSkillId,
  nowMs: number
): DomainEvent[] {
  const enc = draft.encounter;
  if (!enc || enc.status !== 'running') {
    reject('requirement_not_met', 'cannot use combat skill when encounter is not running');
  }
  if (enc.playerAction !== null) {
    reject('busy', 'a combat skill is already in progress');
  }
  const skillDef = CONTENT.combatSkills[skillId];
  if (!skillDef) {
    reject('unknown_target', `unknown combat skill "${String(skillId)}"`);
  }
  if (draft.cooldowns[skillId] > 0) {
    reject(
      'requirement_not_met',
      `skill "${skillId}" is on cooldown (${draft.cooldowns[skillId]} ms remaining)`
    );
  }

  enc.playerAction = {
    skillId,
    remainingMs: skillDef.durationMs,
  };

  return [
    {
      type: 'SYSTEM_NOTE',
      message: `Queued ${skillDef.name} (${skillDef.durationMs} ms)`,
      timestampMs: nowMs,
    },
  ];
}

export function endEncounter(
  draft: GameState,
  outcome: 'victory' | 'defeat' | 'retreat',
  nowMs: number
): DomainEvent[] {
  const enc = draft.encounter;
  if (!enc) {
    return [];
  }

  const enemyDef = CONTENT.enemies[enc.enemyId];
  const encounterId = enc.encounterId;
  const events: DomainEvent[] = [];

  if (enc.guardedRemainingMs > 0) {
    events.push({ type: 'STATUS_CHANGED', status: 'guarded', active: false, timestampMs: nowMs });
  }

  draft.encounter = null;
  draft.completedActionIds.push(encounterId);

  if (outcome === 'victory') {
    const items: ItemQty[] = resolveRewardTable(enemyDef.rewards, draft.rng);
    const delivery = deliverVictoryItems(draft, items, encounterId);

    const charLevelUps = applyExpGain(draft.character, enemyDef.characterExp, CHARACTER_THRESHOLDS);
    const combatLevelUps = applyExpGain(
      draft.skills.combat,
      enemyDef.combatExp,
      PROFICIENCY_THRESHOLDS
    );

    events.push({
      type: 'ENCOUNTER_ENDED',
      encounterId,
      outcome: 'victory',
      characterExp: enemyDef.characterExp,
      combatExp: enemyDef.combatExp,
      itemsGained: items,
      pendingLootCreated: !delivery.toBag,
      timestampMs: nowMs,
    });

    for (const newLevel of charLevelUps) {
      events.push({ type: 'LEVEL_UP', track: 'character', newLevel, timestampMs: nowMs });
    }
    for (const newLevel of combatLevelUps) {
      events.push({ type: 'LEVEL_UP', track: 'combat', newLevel, timestampMs: nowMs });
    }

    if (draft.autoCombat.enabled) {
      draft.autoCombat.killsCompleted += 1;
      if (draft.autoCombat.stopRules.stopOnPendingLoot && draft.pendingLoot !== null) {
        draft.autoCombat.enabled = false;
        draft.autoCombat.lastStopReason = 'pending_loot_unclaimed';
        events.push({
          type: 'AUTO_COMBAT_STOPPED',
          reason: 'pending_loot_unclaimed',
          timestampMs: nowMs,
        });
      } else if (
        draft.autoCombat.stopRules.killGoal !== null &&
        draft.autoCombat.killsCompleted >= draft.autoCombat.stopRules.killGoal
      ) {
        draft.autoCombat.enabled = false;
        draft.autoCombat.lastStopReason = 'kill_goal_reached';
        events.push({
          type: 'AUTO_COMBAT_STOPPED',
          reason: 'kill_goal_reached',
          timestampMs: nowMs,
        });
      }
    }
    return events;
  }

  if (outcome === 'defeat') {
    const stats = currentStats(draft);
    draft.character.currentHp = Math.max(1, Math.floor(stats.maxHp * RULES.defeatRecoverRatio));
    events.push({
      type: 'ENCOUNTER_ENDED',
      encounterId,
      outcome: 'defeat',
      characterExp: 0,
      combatExp: 0,
      itemsGained: [],
      pendingLootCreated: false,
      timestampMs: nowMs,
    });
    return events;
  }

  // Retreat: keep current HP and cooldowns, clear encounter/statuses/pending action
  events.push({
    type: 'ENCOUNTER_ENDED',
    encounterId,
    outcome: 'retreat',
    characterExp: 0,
    combatExp: 0,
    itemsGained: [],
    pendingLootCreated: false,
    timestampMs: nowMs,
  });
  return events;
}

export function retreat(draft: GameState, nowMs: number): DomainEvent[] {
  if (!draft.encounter) {
    reject('requirement_not_met', 'no active encounter to retreat from');
  }
  return endEncounter(draft, 'retreat', nowMs);
}

export function pauseEncounter(
  draft: GameState,
  reason: 'user' | 'lifecycle',
  nowMs: number
): DomainEvent[] {
  if (!draft.encounter || draft.encounter.status !== 'running') {
    reject('requirement_not_met', 'cannot pause encounter when it is not running');
  }
  draft.encounter.status = 'paused';
  return [
    {
      type: 'SYSTEM_NOTE',
      message: `Encounter paused (${reason})`,
      timestampMs: nowMs,
    },
  ];
}

export function resumeEncounter(draft: GameState, nowMs: number): DomainEvent[] {
  if (!draft.encounter || draft.encounter.status !== 'paused') {
    reject('requirement_not_met', 'cannot resume encounter when it is not paused');
  }
  draft.encounter.status = 'running';
  return [
    {
      type: 'SYSTEM_NOTE',
      message: 'Encounter resumed',
      timestampMs: nowMs,
    },
  ];
}

export function tickCombat(
  draft: GameState,
  deltaMs: number,
  nowMs: number,
  options?: { allowAutoCombat?: boolean }
): DomainEvent[] {
  if (draft.encounter?.status === 'paused') {
    // Paused encounter freezes both encounter timers and player cooldowns
    return [];
  }

  const allowAutoCombat = options?.allowAutoCombat ?? true;
  const events: DomainEvent[] = [];
  let remaining = deltaMs;

  while (remaining > 0 && draft.encounter && draft.encounter.status === 'running') {
    const enc = draft.encounter;

    if (allowAutoCombat && draft.autoCombat.enabled && enc.playerAction === null) {
      const stats = currentStats(draft);
      const hpRatio = draft.character.currentHp / stats.maxHp;
      if (hpRatio < draft.autoCombat.stopRules.minHpRatio) {
        draft.autoCombat.enabled = false;
        draft.autoCombat.lastStopReason = 'low_hp';
        events.push({ type: 'AUTO_COMBAT_STOPPED', reason: 'low_hp', timestampMs: nowMs });
      } else {
        const chosen = chooseAutoCombatSkill(draft);
        events.push(...useCombatSkill(draft, chosen, nowMs));
      }
    }
    const playerRem = enc.playerAction ? enc.playerAction.remainingMs : Number.POSITIVE_INFINITY;
    const enemyRem = enc.enemyAction.remainingMs;
    const guardRem = enc.guardedRemainingMs > 0 ? enc.guardedRemainingMs : Number.POSITIVE_INFINITY;

    const step = Math.min(remaining, playerRem, enemyRem, guardRem);
    const guardWasActive = enc.guardedRemainingMs > 0;

    remaining -= step;
    if (enc.playerAction) {
      enc.playerAction.remainingMs = Math.max(0, enc.playerAction.remainingMs - step);
    }
    enc.enemyAction.remainingMs = Math.max(0, enc.enemyAction.remainingMs - step);
    enc.guardedRemainingMs = Math.max(0, enc.guardedRemainingMs - step);
    enc.enemyCooldownMs = Math.max(0, enc.enemyCooldownMs - step);
    tickPlayerCooldowns(draft, step);

    // 1. Player action resolves first on equal timestamp (Tie-break A4)
    if (enc.playerAction && enc.playerAction.remainingMs === 0) {
      const skillId = enc.playerAction.skillId;
      const skillDef = CONTENT.combatSkills[skillId];
      enc.playerAction = null;
      draft.cooldowns[skillId] = skillDef.cooldownMs;

      if (skillDef.appliesGuarded) {
        enc.guardedRemainingMs = RULES.guardedDurationMs;
        events.push({
          type: 'STATUS_CHANGED',
          status: 'guarded',
          active: true,
          timestampMs: nowMs,
        });
      } else {
        const stats = currentStats(draft);
        const enemyDef = CONTENT.enemies[enc.enemyId];
        const dmg = computeDamage({
          attack: stats.attack,
          coefficient: skillDef.coefficient,
          targetArmor: enemyDef.armor,
          incomingMultiplier: 1,
        });
        enc.enemyHp = Math.max(0, enc.enemyHp - dmg);
        events.push({
          type: 'COMBAT_ACTION_RESOLVED',
          actor: 'player',
          skillId,
          damage: dmg,
          targetHpAfter: enc.enemyHp,
          timestampMs: nowMs,
        });
        if (enc.enemyHp <= 0) {
          events.push(...endEncounter(draft, 'victory', nowMs));
          break;
        }
      }
    }

    // 2. Status expiry resolves before enemy action on equal timestamp (A4)
    if (guardWasActive && enc.guardedRemainingMs === 0) {
      events.push({
        type: 'STATUS_CHANGED',
        status: 'guarded',
        active: false,
        timestampMs: nowMs,
      });
    }

    // 3. Enemy action resolves
    if (enc.enemyAction.remainingMs === 0) {
      const enemyDef = CONTENT.enemies[enc.enemyId];
      const enemySkillId = enc.enemyAction.skillId;
      const coefficient =
        enemySkillId === 'shell_bash' && enemyDef.special ? enemyDef.special.coefficient : 1.0;
      const stats = currentStats(draft);
      const incomingMultiplier =
        enc.guardedRemainingMs > 0 ? RULES.guardedIncomingMultiplier : 1.0;
      const dmg = computeDamage({
        attack: enemyDef.attack,
        coefficient,
        targetArmor: stats.armor,
        incomingMultiplier,
      });

      draft.character.currentHp = Math.max(0, draft.character.currentHp - dmg);
      if (enemySkillId === 'shell_bash' && enemyDef.special) {
        enc.enemyCooldownMs = enemyDef.special.cooldownMs;
      }

      events.push({
        type: 'COMBAT_ACTION_RESOLVED',
        actor: 'enemy',
        skillId: enemySkillId,
        damage: dmg,
        targetHpAfter: draft.character.currentHp,
        timestampMs: nowMs,
      });

      if (draft.character.currentHp <= 0) {
        events.push(...endEncounter(draft, 'defeat', nowMs));
        break;
      }

      enc.enemyAction = pickNextEnemyAction(enc.enemyId, enc.enemyCooldownMs);
    }
  }

  // Remaining time after encounter ends (or when no encounter is running) ticks player cooldowns
  if (remaining > 0 && draft.encounter === null) {
    tickPlayerCooldowns(draft, remaining);
  }

  return events;
}
