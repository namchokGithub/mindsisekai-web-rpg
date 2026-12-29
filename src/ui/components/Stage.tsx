import { useEffect, useRef, useState, type ReactNode } from 'react';
import { isWaitingForRespawn } from '../../core/activity';
import { CONTENT, RULES, type NodeId, type RecipeId } from '../../core/content';
import { currentStats } from '../../core/equipment';
import type { DomainEvent, GameState } from '../../core/types';
import { artUrl, isHiResFor, playerArtId } from '../art/art';
import { ArtImage } from '../art/ArtImage';
import { useSinceCommit } from '../hooks/useSinceCommit';
import { useStageFx, type StageSide } from '../hooks/useStageFx';
import { liveSeconds, reasonText, targetText } from '../labels';
import { activityPage, isSkillPage, stageShowsWork, type PageId } from '../nav';
import { enemyIcon, nodeIcon, recipeIcon } from '../pixel/icon-map';
import type { IconName } from '../pixel/icons';
import { PixelIcon } from '../pixel/PixelIcon';
import { ActivityControls, type ActivityControlHandlers } from './ActivityControls';
import { Bar } from './Bar';

interface StageProps {
  state: GameState;
  page: PageId;
  /** Background scene id (`src/assets/art/backgrounds/<scene>.webp|png`). */
  scene: string;
  disabled?: boolean;
  controls: ActivityControlHandlers;
  events: readonly DomainEvent[];
}

/** Backgrounds are specced at 320×180; anything much larger is smoothed instead of pixelated. */
function useSmoothBackground(url: string | null): boolean {
  const [smooth, setSmooth] = useState(false);
  useEffect(() => {
    if (!url) return;
    const img = new Image();
    img.onload = () => setSmooth(isHiResFor(img.naturalWidth, 320));
    img.src = url;
    return () => {
      img.onload = null;
    };
  }, [url]);
  return url !== null && smooth;
}

/** Stops the player asked for or expects; anything else is worth explaining on the Stage. */
const EXPECTED_STOPS: ReadonlySet<string> = new Set(['completed', 'user_stopped']);

interface Target {
  kind: 'cards' | 'actors';
  id: string;
  icon: IconName;
}

function activityTarget(state: GameState): Target | null {
  const { activity } = state;
  if (activity.kind === 'gather') {
    return { kind: 'cards', id: String(activity.targetId), icon: nodeIcon(String(activity.targetId)) ?? 'ore_vein' };
  }
  if (activity.kind === 'craft') {
    const recipe = CONTENT.recipes[activity.targetId as RecipeId];
    return {
      kind: 'cards',
      id: String(activity.targetId),
      icon: recipeIcon(recipe?.output.itemId) ?? 'hammer',
    };
  }
  if (activity.kind === 'harvest') return { kind: 'cards', id: 'farm_plot', icon: 'wheat' };
  return null;
}

/**
 * The main screen at the top of a page: the location background, the player on the left,
 * the current target on the right, and the current activity with its controls.
 */
export function Stage({ state, page, scene, disabled = false, controls, events }: StageProps) {
  const { activity, encounter } = state;
  const owner = activityPage(state);
  const showsWork = stageShowsWork(page, state);
  const running = encounter ? encounter.status === 'running' : activity.status === 'running';
  const waiting = isWaitingForRespawn(state);
  const sinceCommit = useSinceCommit(state, showsWork && running);
  const bg = artUrl('backgrounds', scene);
  const smoothBg = useSmoothBackground(bg);
  const originId = state.character.originId;
  const originName = CONTENT.origins[originId]?.name ?? originId;
  const playerArt = playerArtId(originId, state.character.classId);

  const playerBody = useRef<HTMLDivElement>(null);
  const targetBody = useRef<HTMLDivElement>(null);
  const { floats, fallen } = useStageFx(events, page, { player: playerBody, target: targetBody });
  const isFallen = fallen !== null && !(showsWork && encounter);

  let target: Target | null = isFallen
    ? { kind: 'actors', id: fallen, icon: enemyIcon(fallen) ?? 'green_slime' }
    : null;
  let overlay: ReactNode = null;
  let playerGauge: ReactNode = null;
  let targetGauge: ReactNode = null;

  if (showsWork && encounter) {
    const enemy = CONTENT.enemies[encounter.enemyId];
    const stats = currentStats(state);
    const actIn = Math.max(0, encounter.enemyAction.remainingMs - sinceCommit);
    // Boss phase 2 swaps to `<enemy>_p2` art when that file exists.
    const p2 = encounter.bossPhase === 2 && artUrl('actors', `${encounter.enemyId}_p2`) ? `${encounter.enemyId}_p2` : null;
    target = { kind: 'actors', id: p2 ?? encounter.enemyId, icon: enemyIcon(encounter.enemyId) ?? 'green_slime' };
    const cast = encounter.playerAction;
    const castMax = cast ? CONTENT.combatSkills[cast.skillId].durationMs : 1;
    const castIn = cast ? Math.max(0, cast.remainingMs - sinceCommit) : 0;
    const guarded = Math.max(0, encounter.guardedRemainingMs - sinceCommit);
    const actMax =
      encounter.telegraphing && enemy.boss ? enemy.boss.telegraphDurationMs : enemy.attackIntervalMs;
    playerGauge = (
      <div className="stage-gauge">
        <Bar value={cast ? castMax - castIn : 0} max={castMax} live={running && cast !== null} />
        <span className="num">
          {cast ? `${CONTENT.combatSkills[cast.skillId].name} ${liveSeconds(castIn)}` : 'Ready'}
        </span>
        {guarded > 0 && <span className="num stage-guarded">Guarded {liveSeconds(guarded)}</span>}
      </div>
    );
    targetGauge = (
      <div className="stage-gauge" data-telegraph={encounter.telegraphing}>
        <Bar value={actMax - actIn} max={actMax} live={running} />
        <span className="num">
          {encounter.telegraphing ? encounter.enemyAction.skillId.replace(/_/g, ' ') : 'Attack'} {liveSeconds(actIn)}
        </span>
      </div>
    );
    overlay = (
      <div className="stage-plates">
        <div className="stage-plate">
          <span className="stage-name">{state.character.name}</span>
          <span className="num">
            {state.character.currentHp}/{stats.maxHp}
          </span>
          <Bar value={state.character.currentHp} max={stats.maxHp} tone="hp" label="Your health" />
        </div>
        <div className="stage-flags">
          {encounter.bossPhase && <span className="chip num">Phase {encounter.bossPhase}</span>}
          {!running && <span className="chip chip-gold">Paused</span>}
        </div>
        <div className="stage-plate stage-plate-enemy">
          <span className="stage-name">{enemy.name}</span>
          <span className="num">
            {encounter.enemyHp}/{enemy.maxHp}
          </span>
          <Bar value={encounter.enemyHp} max={enemy.maxHp} tone="hp" label="Enemy health" />
        </div>
      </div>
    );
  } else if (showsWork && activity.kind) {
    target = activityTarget(state);
    const node = activity.kind === 'gather' ? state.nodes[activity.targetId as NodeId] : undefined;
    const elapsed =
      running && !waiting
        ? Math.min(activity.durationMs, activity.elapsedMs + sinceCommit)
        : activity.elapsedMs;
    overlay = (
      <div className="stage-overlay">
        <span className="stage-name">{targetText(activity.kind, activity.targetId)}</span>
        {(waiting || !running) && <span className="chip chip-gold">{waiting ? 'Waiting' : 'Paused'}</span>}
        {state.queue.entries.length > 0 && (
          <span className="chip num">
            Queue {state.queue.entries.length}/{RULES.queueMaxEntries}
          </span>
        )}
        <div className="stage-progress">
          <Bar value={elapsed} max={activity.durationMs} size="lg" label="Activity progress" live={running && !waiting} />
          <span className="num">
            {waiting && node
              ? `Respawns in ${liveSeconds(node.respawnRemainingMs - sinceCommit)}`
              : `${liveSeconds(elapsed, 'elapsed')} / ${liveSeconds(activity.durationMs, 'elapsed')}`}
          </span>
        </div>
        <ActivityControls state={state} disabled={disabled} {...controls} />
      </div>
    );
  } else if (owner === null && activity.lastStopReason && !EXPECTED_STOPS.has(activity.lastStopReason)) {
    overlay = (
      <div className="stage-overlay stage-overlay-quiet" role="status">
        Stopped: {reasonText(activity.lastStopReason)}
      </div>
    );
  }

  return (
    <section
      className={`stage${isSkillPage(page) ? ' stage-compact' : ''}${bg ? '' : ' stage-fallback'}${smoothBg ? ' art-smooth' : ''}`}
      data-scene={scene}
      data-page={page}
      data-fight={showsWork && encounter !== null}
      style={bg ? { backgroundImage: `url(${bg})` } : undefined}
      aria-label="Stage"
    >
      <div className="stage-actor stage-actor-player">
        <div ref={playerBody} className="stage-actor-body">
          {playerArt ? (
            <ArtImage kind="actors" id={playerArt} fallbackIcon="star" size={64} className="stage-actor-img" />
          ) : (
            <div className="stage-placeholder">
              <PixelIcon name="star" scale={3} />
              <span>{originName}</span>
            </div>
          )}
        </div>
        {playerGauge}
      </div>
      {target && (
        <div className={`stage-actor stage-actor-target${target.kind === 'actors' ? ' is-enemy' : ''}`}>
          <div ref={targetBody} className="stage-actor-body" data-fallen={isFallen}>
            <ArtImage kind={target.kind} id={target.id} fallbackIcon={target.icon} size={64} className="stage-actor-img" />
          </div>
          {targetGauge}
        </div>
      )}
      {overlay}
      {(['player', 'target'] as const satisfies readonly StageSide[]).map((side) => (
        // Decorative: every result is also in the Event Log. Kept apart from the actor so loot still shows once it is gone.
        <div key={side} className={`stage-actor stage-actor-${side} stage-floats`} aria-hidden="true">
          {floats
            .filter((f) => f.side === side)
            .map((f) => (
              <span key={f.id} className="stage-float num" data-tone={f.tone} style={{ animationDelay: `${f.delayMs}ms` }}>
                {f.icon && <PixelIcon name={f.icon} scale={2} />}
                {f.text}
              </span>
            ))}
        </div>
      ))}
    </section>
  );
}
