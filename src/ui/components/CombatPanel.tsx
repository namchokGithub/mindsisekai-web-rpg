import { CONTENT, type CombatSkillId, type DungeonId, type EnemyId } from '../../core/content';
import { currentStats } from '../../core/equipment';
import { explainStartBlock } from '../../core/requirements';
import type { GameState } from '../../core/types';
import { artUrl, playerArtId } from '../art/art';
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
  onUseSkill: (skillId: CombatSkillId) => void;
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

/** Compares Guard timing with the telegraphed hit so the player knows whether Guard will cover it. */
function guardAdvice(state: GameState, sinceCommit: number): string {
  const enc = state.encounter;
  if (!enc) return '';
  const live = (ms: number) => Math.max(0, ms - sinceCommit);
  const hitIn = live(enc.enemyAction.remainingMs);
  const guarded = live(enc.guardedRemainingMs);
  const guardCast = CONTENT.combatSkills.guard.durationMs;
  if (enc.guardedRemainingMs > 0) {
    return guarded >= hitIn
      ? `Guard is up (${liveSeconds(guarded)}) and will block it.`
      : `Guard ends ${liveSeconds(hitIn - guarded)} before the hit.`;
  }
  if (enc.playerAction?.skillId === 'guard') {
    const castIn = live(enc.playerAction.remainingMs);
    return castIn <= hitIn
      ? `Guard goes up in ${liveSeconds(castIn)} — in time.`
      : 'Guard will go up too late.';
  }
  if (enc.playerAction) {
    const free = live(enc.playerAction.remainingMs);
    return free + guardCast <= hitIn
      ? `Guard after your current move (${liveSeconds(free)}) still makes it.`
      : `Your current move ends in ${liveSeconds(free)} — too late to Guard.`;
  }
  const cd = live(state.cooldowns.guard);
  if (state.cooldowns.guard > 0) {
    return cd + guardCast <= hitIn
      ? `Guard ready in ${liveSeconds(cd)} — use it then.`
      : `Guard is on cooldown (${liveSeconds(cd)}) — it won't be ready in time.`;
  }
  return guardCast <= hitIn
    ? `Use Guard now (takes ${liveSeconds(guardCast)}).`
    : 'Too late to Guard.';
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
      <section className="card combat-status">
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

function FightView({ state, disabled = false, onUseSkill, onPause, onResume, onRetreat }: CombatPanelProps) {
  const enc = state.encounter!;
  const stats = currentStats(state);
  const enemy = CONTENT.enemies[enc.enemyId];
  // Display-only interpolation between 1s commits; committed state and logs are unchanged.
  const sinceCommit = useSinceCommit(state, enc.status === 'running');
  const live = (ms: number) => Math.max(0, ms - sinceCommit);
  const enemyActMax =
    enc.telegraphing && enemy.boss ? enemy.boss.telegraphDurationMs : enemy.attackIntervalMs;
  const enemyActIn = live(enc.enemyAction.remainingMs);
  const cast = enc.playerAction;
  const castMax = cast ? CONTENT.combatSkills[cast.skillId].durationMs : 1;
  const castIn = cast ? live(cast.remainingMs) : 0;
  const running = enc.status === 'running';
  const enemyArtId =
    enc.bossPhase === 2 && artUrl('actors', `${enc.enemyId}_p2`) ? `${enc.enemyId}_p2` : enc.enemyId;

  return (
    <section className="card fight-view">
      <div className="card-head">
        <h2>
          {state.dungeon
            ? `${CONTENT.dungeons[state.dungeon.dungeonId].name} · Stage ${state.dungeon.stageIndex + 1}`
            : 'Combat'}
        </h2>
        <span className="chip chip-active">Auto Combat</span>
        {!running && <span className="chip chip-gold">Paused</span>}
      </div>

      <div className="fight-cards">
        <div className="fight-card">
          <ArtImage
            kind="actors"
            id={playerArtId(state.character.originId, state.character.classId)}
            fallbackIcon="heart"
            size={64}
          />
          <div className="fight-card-main">
            <div className="row-title">{state.character.name}</div>
            <Bar value={state.character.currentHp} max={stats.maxHp} tone="hp" label="Your health" />
            <span className="meta num">
              HP {state.character.currentHp} / {stats.maxHp}
            </span>
            <Bar value={cast ? castMax - castIn : 0} max={castMax} live={running && cast !== null} label="Your action" />
            <span className="meta num">
              {cast
                ? `${CONTENT.combatSkills[cast.skillId]?.name ?? cast.skillId} in ${liveSeconds(castIn)}`
                : 'Ready'}
              {enc.guardedRemainingMs > 0 ? ` · Guarded ${liveSeconds(live(enc.guardedRemainingMs))}` : ''}
            </span>
          </div>
        </div>

        <div className="fight-card fight-card-enemy" data-telegraph={enc.telegraphing}>
          <ArtImage
            kind="actors"
            id={enemyArtId}
            fallbackIcon={enemyIcon(enc.enemyId) ?? 'green_slime'}
            size={64}
           
          />
          <div className="fight-card-main">
            <div className="row-title">
              {enemy.name}
              {enc.bossPhase ? ` (Phase ${enc.bossPhase})` : ''}
            </div>
            <Bar value={enc.enemyHp} max={enemy.maxHp} tone="hp" label="Enemy health" />
            <span className="meta num">
              HP {enc.enemyHp} / {enemy.maxHp}
            </span>
            <Bar value={enemyActMax - enemyActIn} max={enemyActMax} live={running} label="Enemy action" />
            <span className="meta num">
              {enc.telegraphing
                ? `${enc.enemyAction.skillId.replace(/_/g, ' ')} in ${liveSeconds(enemyActIn)}!`
                : `Acts in ${liveSeconds(enemyActIn)}`}
            </span>
          </div>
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
            {enemy.name} is charging {enc.enemyAction.skillId.replace(/_/g, ' ')} — hits in{' '}
            {liveSeconds(enemyActIn)}
          </strong>
          <div>{guardAdvice(state, sinceCommit)}</div>
        </div>
      )}

      <div className="skill-row">
        {SKILL_IDS.map((skillId) => {
          const skillDef = CONTENT.combatSkills[skillId];
          const cd = live(state.cooldowns[skillId]);
          const skillDisabled = disabled || !running || enc.playerAction !== null || state.cooldowns[skillId] > 0;
          const cdRatio = skillDef.cooldownMs > 0 ? Math.min(1, cd / skillDef.cooldownMs) : 0;
          return (
            <button
              key={skillId}
              type="button"
              className="btn-primary skill-btn"
              disabled={skillDisabled}
              onClick={() => onUseSkill(skillId)}
            >
              <span className="skill-btn-cd" style={{ transform: `scaleY(${cdRatio})` }} aria-hidden="true" />
              <PixelIcon name={combatSkillIcon(skillId) ?? 'iron_sword'} scale={2} />
              <span>{skillDef.name}</span>
              {state.cooldowns[skillId] > 0 && <span className="num">{liveSeconds(cd)}</span>}
            </button>
          );
        })}
      </div>

      <div className="button-row">
        {running ? (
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
    </section>
  );
}
