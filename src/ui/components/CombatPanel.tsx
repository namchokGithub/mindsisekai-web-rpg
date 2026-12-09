import { CONTENT, type CombatSkillId, type EnemyId } from '../../core/content';
import { currentStats } from '../../core/equipment';
import { explainStartBlock } from '../../core/requirements';
import type { GameState } from '../../core/types';
import { reasonText, seconds } from '../labels';
import { Bar } from './Bar';
import { combatSkillIcon, enemyIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface CombatPanelProps {
  state: GameState;
  disabled?: boolean;
  onStartEncounter: (enemyId: EnemyId) => void;
  onUseSkill: (skillId: CombatSkillId) => void;
  onToggleAutoCombat: (enabled: boolean) => void;
  onPause: () => void;
  onResume: () => void;
  onRetreat: () => void;
}

const ENEMY_IDS: readonly EnemyId[] = ['green_slime', 'cave_beetle'];
const SKILL_IDS: readonly CombatSkillId[] = ['basic_attack', 'slash', 'guard'];

/** Compares Guard timing with the telegraphed hit so the player knows whether Guard will cover it. */
function guardAdvice(state: GameState): string {
  const enc = state.encounter;
  if (!enc) return '';
  const hitIn = enc.enemyAction.remainingMs;
  const guardCast = CONTENT.combatSkills.guard.durationMs;
  if (enc.guardedRemainingMs > 0) {
    return enc.guardedRemainingMs >= hitIn
      ? `Guard is up (${seconds(enc.guardedRemainingMs)}) and will block it.`
      : `Guard ends ${seconds(hitIn - enc.guardedRemainingMs)} before the hit.`;
  }
  if (enc.playerAction?.skillId === 'guard') {
    return enc.playerAction.remainingMs <= hitIn
      ? `Guard goes up in ${seconds(enc.playerAction.remainingMs)} — in time.`
      : 'Guard will go up too late.';
  }
  if (enc.playerAction) {
    const free = enc.playerAction.remainingMs;
    return free + guardCast <= hitIn
      ? `Guard after your current move (${seconds(free)}) still makes it.`
      : `Your current move ends in ${seconds(free)} — too late to Guard.`;
  }
  const cd = state.cooldowns.guard;
  if (cd > 0) {
    return cd + guardCast <= hitIn
      ? `Guard ready in ${seconds(cd)} — use it then.`
      : `Guard is on cooldown (${seconds(cd)}) — it won't be ready in time.`;
  }
  return guardCast <= hitIn
    ? `Use Guard now (takes ${seconds(guardCast)}).`
    : 'Too late to Guard.';
}

export function CombatPanel({
  state,
  disabled = false,
  onStartEncounter,
  onUseSkill,
  onToggleAutoCombat,
  onPause,
  onResume,
  onRetreat,
}: CombatPanelProps) {
  const stats = currentStats(state);
  const enc = state.encounter;

  return (
    <section className="card">
      <div className="card-head">
        <h2>Combat</h2>
        <label className="meta">
          <input
            type="checkbox"
            checked={state.autoCombat.enabled}
            disabled={disabled}
            onChange={(e) => onToggleAutoCombat(e.target.checked)}
          />{' '}
          Auto Combat (Online)
        </label>
      </div>
      {state.autoCombat.lastStopReason && (
        <p className="meta">Auto combat stopped: {reasonText(state.autoCombat.lastStopReason)}</p>
      )}
      {!enc ? (
        <div className="list">
          {ENEMY_IDS.map((enemyId) => {
            const def = CONTENT.enemies[enemyId];
            const blockReason = explainStartBlock(state, { kind: 'encounter', enemyId });
            return (
              <div key={enemyId} className="row has-icon">
                <PixelIcon name={enemyIcon(enemyId) ?? 'green_slime'} scale={3} />
                <div>
                  <div className="row-title">{def.name}</div>
                  <div className="row-sub">
                    <span className="chip">HP {def.maxHp}</span>
                    <span className="chip">ATK {def.attack}</span>
                    <span className="chip">ARM {def.armor}</span>
                  </div>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={disabled || blockReason !== null}
                    onClick={() => onStartEncounter(enemyId)}
                  >
                    Fight {def.name}
                  </button>
                </div>
                {blockReason && blockReason !== 'busy' && (
                  <p className="reason">{reasonText(blockReason)}</p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div>
          <div className="fighters">
            <div className="fighter">
              <PixelIcon name="heart" scale={2} />
              <div className="row-title">You</div>
              <div className="meta">
                HP <strong className="num">{state.character.currentHp} / {stats.maxHp}</strong>
              </div>
              <Bar value={state.character.currentHp} max={stats.maxHp} tone="hp" />
            </div>
            <div className="fighter" data-telegraph={enc.telegraphing}>
              <PixelIcon name={enemyIcon(enc.enemyId) ?? 'green_slime'} scale={4} className="fighter-sprite" />
              <div className="row-title">
                {CONTENT.enemies[enc.enemyId].name}
                {enc.bossPhase ? ` (Phase ${enc.bossPhase})` : ''}
              </div>
              <div className="meta">
                HP <strong className="num">{enc.enemyHp} / {CONTENT.enemies[enc.enemyId].maxHp}</strong>
              </div>
              <Bar value={enc.enemyHp} max={CONTENT.enemies[enc.enemyId].maxHp} tone="hp" />
            </div>
          </div>
          {enc.status === 'paused' && state.autoCombat.lastStopReason === 'low_hp' && (
            <p role="alert" className="banner banner-warn">
              Auto combat stopped at low HP and paused the fight. Retreat, or queue Guard and resume.
            </p>
          )}
          {enc.telegraphing && (
            <div role="alert" className="banner banner-warn">
              <strong>
                {CONTENT.enemies[enc.enemyId].name} is charging{' '}
                {enc.enemyAction.skillId.replace(/_/g, ' ')} — hits in {seconds(enc.enemyAction.remainingMs)}
              </strong>
              <div>{guardAdvice(state)}</div>
            </div>
          )}
          <p className="meta">
            {enc.status === 'paused' ? 'Paused · ' : ''}
            Enemy acts in {seconds(enc.enemyAction.remainingMs)}
            {enc.playerAction
              ? ` · Your ${CONTENT.combatSkills[enc.playerAction.skillId]?.name ?? enc.playerAction.skillId} lands in ${seconds(enc.playerAction.remainingMs)}`
              : ''}
            {enc.guardedRemainingMs > 0 ? ` · Guarded ${seconds(enc.guardedRemainingMs)}` : ''}
          </p>

          <div className="button-row">
            {SKILL_IDS.map((skillId) => {
              const skillDef = CONTENT.combatSkills[skillId];
              const cd = state.cooldowns[skillId];
              const skillDisabled =
                disabled || enc.status !== 'running' || enc.playerAction !== null || cd > 0;
              return (
                <button
                  key={skillId}
                  type="button"
                  className="btn-primary"
                  disabled={skillDisabled}
                  onClick={() => onUseSkill(skillId)}
                >
                  <PixelIcon name={combatSkillIcon(skillId) ?? 'iron_sword'} scale={1} />
                  {skillDef.name}
                  {cd > 0 ? ` (${(cd / 1000).toFixed(1)}s)` : ''}
                </button>
              );
            })}
          </div>

          <div className="button-row">
            {enc.status === 'running' ? (
              <button type="button" disabled={disabled} onClick={onPause}>
                Pause Combat
              </button>
            ) : (
              <button type="button" className="btn-primary" disabled={disabled} onClick={onResume}>
                Resume Combat
              </button>
            )}
            <button type="button" className="btn-danger" disabled={disabled} onClick={onRetreat}>
              Retreat
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
