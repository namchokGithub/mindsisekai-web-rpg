import { CONTENT, type CombatSkillId, type EnemyId } from '../../core/content';
import { currentStats } from '../../core/equipment';
import { explainStartBlock } from '../../core/requirements';
import type { GameState } from '../../core/types';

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
      <div className="row-between">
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
        <p className="meta">Auto combat stopped: {state.autoCombat.lastStopReason}</p>
      )}
      {!enc ? (
        <div>
          {ENEMY_IDS.map((enemyId) => {
            const def = CONTENT.enemies[enemyId];
            const blockReason = explainStartBlock(state, { kind: 'encounter', enemyId });
            return (
              <div key={enemyId} className="subcard">
                <div className="row-between">
                  <strong>{def.name}</strong>
                  <span className="meta">
                    HP {def.maxHp} · ATK {def.attack} · ARM {def.armor}
                  </span>
                </div>
                <div className="button-row">
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={disabled || blockReason !== null}
                    onClick={() => onStartEncounter(enemyId)}
                  >
                    Fight {def.name}
                  </button>
                  {blockReason && <span className="meta">({blockReason})</span>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div>
          <div className="row-between">
            <strong>
              {CONTENT.enemies[enc.enemyId].name}
              {enc.bossPhase ? ` (Phase ${enc.bossPhase})` : ''}
            </strong>
            <span>
              Enemy HP: <strong>{enc.enemyHp} / {CONTENT.enemies[enc.enemyId].maxHp}</strong>
            </span>
          </div>
          {enc.telegraphing && (
            <p role="alert" className="banner banner-warn">
              Boss Telegraph: {enc.enemyAction.skillId} in{' '}
              {(enc.enemyAction.remainingMs / 1000).toFixed(1)}s — Use Guard!
            </p>
          )}
          <div className="row-between">
            <span>
              Your HP: <strong>{state.character.currentHp} / {stats.maxHp}</strong>
            </span>
            <span>Status: {enc.status}{enc.guardedRemainingMs > 0 ? ` · Guarded (${(enc.guardedRemainingMs / 1000).toFixed(1)}s)` : ''}</span>
          </div>
          <p className="meta">
            Enemy next ({enc.enemyAction.skillId}): {(enc.enemyAction.remainingMs / 1000).toFixed(1)}s
            {enc.playerAction ? ` · Your action (${enc.playerAction.skillId}): ${(enc.playerAction.remainingMs / 1000).toFixed(1)}s` : ''}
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
