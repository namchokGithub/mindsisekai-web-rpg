import { useEffect, useRef } from 'react';
import { CONTENT, type CombatSkillId, type DungeonId, type EnemyId } from '../../core/content';
import { currentStats } from '../../core/equipment';
import { explainStartBlock } from '../../core/requirements';
import type { GameState } from '../../core/types';
import { ArtImage } from '../art/ArtImage';
import { itemText, liveSeconds, reasonText } from '../labels';
import { useSinceCommit } from '../hooks/useSinceCommit';
import { Bar } from './Bar';
import { combatSkillIcon, enemyIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface CombatPanelProps {
  state: GameState;
  disabled?: boolean;
  onStartEncounter: (enemyId: EnemyId) => void;
  onPause: () => void;
  onResume: () => void;
  onRetreat: () => void;
  onStartDungeon: (dungeonId: DungeonId) => void;
  onContinueDungeon: () => void;
  onAbandonDungeon: () => void;
  onUseItem: (slotIndex: number) => void;
}

const ENEMY_IDS: readonly EnemyId[] = ['green_slime', 'cave_beetle'];
const SKILL_IDS: readonly CombatSkillId[] = ['basic_attack', 'slash', 'guard'];

/** Whether Auto Combat's Guard will cover the telegraphed hit (same timing rules as the core). */
function guardStatus(state: GameState, sinceCommit: number): string {
  const enc = state.encounter;
  if (!enc) return '';
  const live = (ms: number) => Math.max(0, ms - sinceCommit);
  const hitIn = live(enc.enemyAction.remainingMs);
  const guardCast = CONTENT.combatSkills.guard.durationMs;
  if (enc.guardedRemainingMs > 0 && live(enc.guardedRemainingMs) >= hitIn) return 'Guard is up and covers the hit.';
  if (enc.playerAction?.skillId === 'guard') {
    return live(enc.playerAction.remainingMs) <= hitIn ? 'Guard goes up in time.' : 'Guard goes up too late.';
  }
  const freeIn = enc.playerAction ? live(enc.playerAction.remainingMs) : 0;
  if (freeIn + guardCast > hitIn) return 'Too late to Guard this hit.';
  if (live(state.cooldowns.guard) > freeIn) return `Guard is on cooldown for ${liveSeconds(live(state.cooldowns.guard))}.`;
  return 'Guard comes next.';
}

/** Starting or ending a fight swaps the whole panel; keep keyboard focus here instead of losing it to the page. */
function useRecoverFocus() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (document.activeElement === null || document.activeElement === document.body) {
      ref.current?.focus({ preventScroll: true });
    }
  }, []);
  return ref;
}

export function CombatPanel(props: CombatPanelProps) {
  return props.state.encounter ? <FightView {...props} /> : <EnemySelect {...props} />;
}

/** Unique drop item ids of an enemy, guaranteed first. */
function dropIds(enemyId: EnemyId): string[] {
  const r = CONTENT.enemies[enemyId].rewards;
  const ids = [
    ...r.guaranteed.map((e) => e.itemId),
    ...r.independent.map((e) => e.itemId),
    ...r.weighted.flatMap((t) => t.entries.map((e) => e.itemId)),
  ];
  return [...new Set(ids)];
}

function EnemySelect({
  state,
  disabled = false,
  onStartEncounter,
  onStartDungeon,
  onContinueDungeon,
  onAbandonDungeon,
  onUseItem,
}: CombatPanelProps) {
  const ref = useRecoverFocus();
  const stats = currentStats(state);
  const dungeon = state.dungeon;
  const ruins = CONTENT.dungeons.ruins_dungeon;
  const isBusy = state.activity.status !== 'idle' || state.dungeon !== null;
  const dungeonBlock =
    state.character.level < ruins.minCharacterLevel
      ? `Requires character Lv ${ruins.minCharacterLevel}`
      : state.world.currentAreaId !== ruins.areaId
        ? `Travel to ${CONTENT.areas[ruins.areaId].name} first`
        : state.pendingLoot !== null
          ? 'Claim pending loot first'
          : isBusy
            ? 'Finish your current activity first'
            : null;
  const consumables = state.inventory.slots
    .map((slot, index) => ({ slot, index }))
    .filter(
      (e): e is { slot: Extract<typeof e.slot, { kind: 'stack' }>; index: number } =>
        e.slot !== null && e.slot.kind === 'stack' && CONTENT.items[e.slot.itemId]?.kind === 'consumable'
    );

  return (
    <>
      <section className="card combat-status" ref={ref} tabIndex={-1} aria-label="Combat">
        <div className="card-head">
          <h2>Combat</h2>
          <span className="chip chip-active">Auto Combat</span>
        </div>
        <div className="combat-status-row">
          <div className="combat-status-hp">
            <span className="meta">
              HP <strong className="num">{state.character.currentHp} / {stats.maxHp}</strong>
            </span>
            <Bar value={state.character.currentHp} max={stats.maxHp} tone="hp" label="Your health" />
          </div>
          <span className="chip num">ATK {stats.attack}</span>
          <span className="chip num">ARM {stats.armor}</span>
          {consumables.map(({ slot, index }) => (
            <button
              key={index}
              type="button"
              className="btn-sm"
              disabled={disabled || state.character.currentHp >= stats.maxHp}
              onClick={() => onUseItem(index)}
            >
              Use {itemText(slot.itemId)} ×{slot.quantity}
            </button>
          ))}
        </div>
        <p className="meta" style={{ margin: 0 }}>Food and potions work between fights only.</p>
      </section>

      <div className="action-grid">
        {ENEMY_IDS.map((enemyId) => {
          const def = CONTENT.enemies[enemyId];
          const block = explainStartBlock(state, { kind: 'encounter', enemyId });
          const titleId = `enemy-${enemyId}`;
          return (
            <article key={enemyId} className="action-card" aria-labelledby={titleId}>
              <div className="action-card-art">
                <ArtImage kind="actors" id={enemyId} fallbackIcon={enemyIcon(enemyId) ?? 'green_slime'} size={96} />
              </div>
              <div className="action-card-head">
                <h3 className="action-card-title" id={titleId}>{def.name}</h3>
              </div>
              <div className="action-card-details">
                <span className="chip num">HP {def.maxHp}</span>
                <span className="chip num">ATK {def.attack}</span>
                <span className="chip num">ARM {def.armor}</span>
              </div>
              <div className="action-card-meta num">
                +{def.characterExp} Char XP · +{def.combatExp} Combat XP
              </div>
              <div className="action-card-meta">Drops: {dropIds(enemyId).map(itemText).join(', ')}</div>
              {block && block !== 'busy' && <p className="reason">{reasonText(block)}</p>}
              <div className="action-card-actions">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={disabled || block !== null}
                  onClick={() => onStartEncounter(enemyId)}
                >
                  Fight {def.name}
                </button>
              </div>
            </article>
          );
        })}

        <article className="action-card action-card-wide" aria-labelledby="dungeon-ruins">
          <div className="action-card-art dungeon-stages">
            {ruins.stages.map((id, index) => (
              <div key={id} className="dungeon-stage" data-current={dungeon?.stageIndex === index}>
                <ArtImage kind="actors" id={id} fallbackIcon={enemyIcon(id) ?? 'green_slime'} size={64} />
                <span className="meta num">
                  {index + 1}. {CONTENT.enemies[id].name}
                </span>
              </div>
            ))}
          </div>
          <div className="action-card-head">
            <h3 className="action-card-title" id="dungeon-ruins">
              Dungeon — {ruins.name}
            </h3>
            {dungeon && (
              <span className="chip chip-gold num">
                Stage {dungeon.stageIndex + 1} / {ruins.stages.length}
              </span>
            )}
          </div>
          {dungeon ? (
            <p className="meta" style={{ margin: 0 }}>
              {dungeon.awaitingContinue ? 'Stage cleared — ready for the next one.' : 'In combat.'}
            </p>
          ) : (
            dungeonBlock && <p className="reason">{dungeonBlock}</p>
          )}
          <div className="action-card-actions">
            {!dungeon && (
              <button
                type="button"
                className="btn-primary"
                disabled={disabled || dungeonBlock !== null}
                onClick={() => onStartDungeon('ruins_dungeon')}
              >
                Enter {ruins.name}
              </button>
            )}
            {dungeon?.awaitingContinue && (
              <button
                type="button"
                className="btn-primary"
                disabled={disabled || state.pendingLoot !== null}
                onClick={onContinueDungeon}
              >
                Continue to Stage {dungeon.stageIndex + 2}
              </button>
            )}
            {dungeon && (
              <button type="button" className="btn-danger" disabled={disabled} onClick={onAbandonDungeon}>
                Abandon Dungeon
              </button>
            )}
          </div>
        </article>
      </div>
    </>
  );
}

/** Controls under the Stage. HP and action timing live on the Stage; Auto Combat picks the skills. */
function FightView({ state, disabled = false, onPause, onResume, onRetreat }: CombatPanelProps) {
  const ref = useRecoverFocus();
  const enc = state.encounter!;
  const running = enc.status === 'running';
  // Display-only interpolation between 1s commits; committed state and logs are unchanged.
  const sinceCommit = useSinceCommit(state, running);
  const live = (ms: number) => Math.max(0, ms - sinceCommit);
  const enemy = CONTENT.enemies[enc.enemyId];

  return (
    <section className="card fight-view" ref={ref} tabIndex={-1} aria-label="Fight">
      <div className="fight-bar">
        <span className="chip chip-active">Auto Combat</span>
        {state.dungeon && (
          <span className="chip chip-gold num">
            {CONTENT.dungeons[state.dungeon.dungeonId].name} · Stage {state.dungeon.stageIndex + 1}
          </span>
        )}
        <ul className="skill-row" aria-label="Skills used by Auto Combat">
          {SKILL_IDS.map((skillId) => {
            const def = CONTENT.combatSkills[skillId];
            const cd = live(state.cooldowns[skillId]);
            const casting = enc.playerAction?.skillId === skillId;
            const cdRatio = def.cooldownMs > 0 ? Math.min(1, cd / def.cooldownMs) : 0;
            return (
              <li key={skillId} className="skill-state" data-casting={casting}>
                <span className="skill-state-cd" style={{ transform: `scaleY(${cdRatio})` }} aria-hidden="true" />
                <PixelIcon name={combatSkillIcon(skillId) ?? 'iron_sword'} scale={2} />
                <span>{def.name}</span>
                {casting && <span className="visually-hidden">in use</span>}
                {cd > 0 && <span className="num">{liveSeconds(cd)}</span>}
              </li>
            );
          })}
        </ul>
        <div className="fight-actions">
          {running ? (
            <button type="button" disabled={disabled} onClick={onPause}>
              Pause
            </button>
          ) : (
            <button type="button" className="btn-primary" disabled={disabled} onClick={onResume}>
              Resume
            </button>
          )}
          <button type="button" className="btn-danger" disabled={disabled} onClick={onRetreat}>
            Retreat
          </button>
        </div>
      </div>

      {enc.status === 'paused' && state.autoCombat.lastStopReason === 'low_hp' && (
        <p role="alert" className="banner banner-warn">
          Auto combat stopped at low HP and paused the fight. Resume or retreat.
        </p>
      )}
      {enc.telegraphing && (
        <div className="banner banner-warn fight-warning">
          {/* Only the static part is announced; the timing text changes every frame. */}
          <strong role="alert">
            {enemy.name} is charging {enc.enemyAction.skillId.replace(/_/g, ' ')}.
          </strong>{' '}
          <span className="num">{guardStatus(state, sinceCommit)}</span>
        </div>
      )}
    </section>
  );
}
