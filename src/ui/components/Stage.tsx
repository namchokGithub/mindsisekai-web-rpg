import { useEffect, useState, type ReactNode } from 'react';
import { isWaitingForRespawn } from '../../core/activity';
import { CONTENT, type NodeId, type RecipeId } from '../../core/content';
import { currentStats } from '../../core/equipment';
import type { GameState } from '../../core/types';
import { artUrl, isHiResFor, playerArtId } from '../art/art';
import { ArtImage } from '../art/ArtImage';
import { useSinceCommit } from '../hooks/useSinceCommit';
import { liveSeconds, targetText } from '../labels';
import { activityPage, type PageId } from '../nav';
import { enemyIcon, nodeIcon, recipeIcon } from '../pixel/icon-map';
import type { IconName } from '../pixel/icons';
import { PixelIcon } from '../pixel/PixelIcon';
import { Bar } from './Bar';

interface StageProps {
  state: GameState;
  page: PageId;
  /** Background scene id (`src/assets/art/backgrounds/<scene>.webp|png`). */
  scene: string;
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

const VERB: Record<string, string> = { gather: 'Gathering', craft: 'Crafting', harvest: 'Harvesting' };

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
 * the current target on the right, and a live overlay. Display only — no commands here.
 */
export function Stage({ state, page, scene }: StageProps) {
  const { activity, encounter } = state;
  const owner = activityPage(state);
  // The dashboard mirrors whatever is running; a skill page only shows its own work.
  const showsWork = owner !== null && (page === 'dashboard' || owner === page);
  const running = encounter ? encounter.status === 'running' : activity.status === 'running';
  const waiting = isWaitingForRespawn(state);
  const sinceCommit = useSinceCommit(state, showsWork && running);
  const bg = artUrl('backgrounds', scene);
  const smoothBg = useSmoothBackground(bg);
  const originId = state.character.originId;
  const originName = CONTENT.origins[originId]?.name ?? originId;
  const playerArt = playerArtId(originId, state.character.classId);

  let target: Target | null = null;
  let overlay: ReactNode = null;

  if (showsWork && encounter) {
    const enemy = CONTENT.enemies[encounter.enemyId];
    const stats = currentStats(state);
    const actIn = Math.max(0, encounter.enemyAction.remainingMs - sinceCommit);
    // Boss phase 2 swaps to `<enemy>_p2` art when that file exists.
    const p2 = encounter.bossPhase === 2 && artUrl('actors', `${encounter.enemyId}_p2`) ? `${encounter.enemyId}_p2` : null;
    target = { kind: 'actors', id: p2 ?? encounter.enemyId, icon: enemyIcon(encounter.enemyId) ?? 'green_slime' };
    overlay = (
      <div className="stage-overlay stage-overlay-fight">
        <div className="stage-fighter">
          <span className="stage-name">{state.character.name}</span>
          <Bar value={state.character.currentHp} max={stats.maxHp} tone="hp" label="Your health" />
          <span className="num meta">
            {state.character.currentHp}/{stats.maxHp} HP
          </span>
        </div>
        <div className={`stage-center${encounter.telegraphing ? ' stage-telegraph' : ''}`}>
          {encounter.telegraphing
            ? `${encounter.enemyAction.skillId.replace(/_/g, ' ')} in ${liveSeconds(actIn)}!`
            : `${encounter.status === 'running' ? 'Enemy acts in' : 'Paused ·'} ${liveSeconds(actIn)}`}
        </div>
        <div className="stage-fighter">
          <span className="stage-name">{enemy?.name ?? encounter.enemyId}</span>
          <Bar value={encounter.enemyHp} max={enemy?.maxHp ?? 1} tone="hp" label="Enemy health" />
          <span className="num meta">
            {encounter.enemyHp}/{enemy?.maxHp ?? '?'} HP
          </span>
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
        <div className="stage-task">
          <span className="stage-verb">{VERB[activity.kind] ?? 'Activity'}</span>
          <span className="stage-name">{targetText(activity.kind, activity.targetId)}</span>
          <span className="chip">{waiting ? 'Waiting' : running ? 'Running' : 'Paused'}</span>
        </div>
        <Bar value={elapsed} max={activity.durationMs} size="lg" live={running && !waiting} />
        <span className="num meta">
          {waiting && node
            ? `Node respawns in ${liveSeconds(node.respawnRemainingMs - sinceCommit)}`
            : `${liveSeconds(elapsed, 'elapsed')} / ${liveSeconds(activity.durationMs, 'elapsed')}`}
        </span>
      </div>
    );
  } else if (owner !== null) {
    overlay = (
      <div className="stage-overlay stage-overlay-quiet">
        <span className="meta">
          Busy elsewhere:{' '}
          {encounter
            ? `fighting ${CONTENT.enemies[encounter.enemyId]?.name ?? encounter.enemyId}`
            : `${VERB[activity.kind ?? ''] ?? 'Working'} ${targetText(activity.kind, activity.targetId)}`}
        </span>
      </div>
    );
  }

  return (
    <section
      className={`stage${bg ? '' : ' stage-fallback'}${smoothBg ? ' art-smooth' : ''}`}
      data-scene={scene}
      data-page={page}
      style={bg ? { backgroundImage: `url(${bg})` } : undefined}
      aria-label="Stage"
    >
      <div className="stage-actor stage-actor-player">
        {playerArt ? (
          <ArtImage kind="actors" id={playerArt} fallbackIcon="star" size={64} className="stage-actor-img" />
        ) : (
          <div className="stage-placeholder">
            <PixelIcon name="star" scale={3} />
            <span>{originName}</span>
          </div>
        )}
      </div>
      {target && (
        <div className={`stage-actor stage-actor-target${target.kind === 'actors' ? ' is-enemy' : ''}`}>
          <ArtImage kind={target.kind} id={target.id} fallbackIcon={target.icon} size={64} className="stage-actor-img" />
        </div>
      )}
      {overlay}
    </section>
  );
}
