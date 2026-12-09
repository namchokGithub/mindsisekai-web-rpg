import { isWaitingForRespawn } from '../../core/activity';
import { CONTENT, RULES, type NodeId, type RecipeId } from '../../core/content';
import { currentStats } from '../../core/equipment';
import { countItem } from '../../core/inventory';
import { computeActionDurationMs } from '../../core/modifiers';
import { explainStartBlock } from '../../core/requirements';
import type { ActivityKind, GameState, RepeatMode } from '../../core/types';
import { useSinceCommit } from '../hooks/useSinceCommit';
import { itemText, liveSeconds, reasonText } from '../labels';
import { nodeIcon, recipeIcon } from '../pixel/icon-map';
import { ActionCard, type ActionCardProgress } from './ActionCard';
import { SkillHeader } from './SkillHeader';

type GatherSkill = 'mining' | 'woodcutting' | 'fishing';
type ProductionSkill = 'smithing' | 'crafting' | 'cooking' | 'alchemy';

interface CommonProps {
  state: GameState;
  disabled?: boolean;
  onEnqueue: (kind: 'gather' | 'craft', targetId: NodeId | RecipeId, repeat: RepeatMode) => void;
}

const NODE_IDS = Object.keys(CONTENT.nodes) as NodeId[];
const RECIPE_IDS = Object.keys(CONTENT.recipes) as RecipeId[];

const START_VERB: Record<GatherSkill, string> = {
  mining: 'Mine',
  woodcutting: 'Chop',
  fishing: 'Fish',
};

function StatusChip({ text, tone }: { text: string; tone: 'active' | 'gold' }) {
  return <span className={`chip chip-${tone}`}>{text}</span>;
}

/** Live progress for the card that owns the running activity; null for every other card. */
function useCardProgress(state: GameState, kind: ActivityKind, targetId: string) {
  const { activity } = state;
  const mine = activity.status !== 'idle' && activity.kind === kind && activity.targetId === targetId;
  const running = mine && activity.status === 'running';
  const waiting = mine && isWaitingForRespawn(state);
  const sinceCommit = useSinceCommit(state, running);
  if (!mine) return { mine, waiting, progress: null as ActionCardProgress | null, sinceCommit };
  const value = running && !waiting ? Math.min(activity.durationMs, activity.elapsedMs + sinceCommit) : activity.elapsedMs;
  return {
    mine,
    waiting,
    sinceCommit,
    progress: {
      value,
      max: activity.durationMs,
      live: running && !waiting,
      text: `${liveSeconds(value, 'elapsed')} / ${liveSeconds(activity.durationMs, 'elapsed')}`,
    } as ActionCardProgress,
  };
}

function GatherCard({ state, disabled = false, onEnqueue, nodeId, onStart }: CommonProps & {
  nodeId: NodeId;
  onStart: (nodeId: NodeId, repeat: RepeatMode) => void;
}) {
  const def = CONTENT.nodes[nodeId];
  const node = state.nodes[nodeId];
  const stats = currentStats(state);
  const durationMs = computeActionDurationMs(def.baseDurationMs, stats[def.speedStat]);
  const block = explainStartBlock(state, { kind: 'gather', nodeId });
  const { mine, waiting, progress, sinceCommit } = useCardProgress(state, 'gather', nodeId);
  const respawnLive = useSinceCommit(state, node.charges === 0 && node.respawnRemainingMs > 0);
  const respawnMs = node.respawnRemainingMs - (mine ? sinceCommit : respawnLive);

  return (
    <ActionCard
      titleId={`node-${nodeId}`}
      title={def.name}
      art={{ kind: 'cards', id: nodeId, icon: nodeIcon(nodeId) ?? 'ore_vein' }}
      meta={`${liveSeconds(durationMs, 'elapsed')} · +${def.skillExp} XP · +${def.characterExp} Char XP`}
      details={
        <>
          <span className="pips" aria-hidden="true">
            {Array.from({ length: def.maxCharges }, (_, i) => (
              <span key={i} className="pip" data-full={i < node.charges} />
            ))}
          </span>
          <span className="num meta">
            {node.charges} / {def.maxCharges}
          </span>
          {node.charges === 0 && <span className="meta">Respawns in {liveSeconds(respawnMs)}</span>}
        </>
      }
      status={mine ? <StatusChip text={waiting ? 'Waiting' : state.activity.status === 'running' ? 'Active' : 'Paused'} tone={waiting || state.activity.status !== 'running' ? 'gold' : 'active'} /> : null}
      active={mine}
      progress={progress}
      startLabel={`${START_VERB[def.skill]} once`}
      startAriaLabel={`Start ${def.skill === 'mining' ? 'Mining' : def.skill === 'woodcutting' ? 'Woodcutting' : 'Fishing'} at ${def.name}`}
      disabled={disabled || block !== null}
      onStart={() => onStart(nodeId, 'once')}
      onRepeat={() => onStart(nodeId, 'repeat_until_stop')}
      queue={{
        disabled: disabled || state.queue.entries.length >= RULES.queueMaxEntries,
        onQueue: () => onEnqueue('gather', nodeId, 'once'),
      }}
      reason={block && block !== 'busy' ? reasonText(block) : null}
    />
  );
}

function RecipeCard({ state, disabled = false, onEnqueue, recipeId, onStart }: CommonProps & {
  recipeId: RecipeId;
  onStart: (recipeId: RecipeId, repeat: RepeatMode) => void;
}) {
  const def = CONTENT.recipes[recipeId];
  const durationMs = computeActionDurationMs(def.baseDurationMs, currentStats(state).productionSpeed);
  const block = explainStartBlock(state, { kind: 'craft', recipeId });
  const { mine, progress } = useCardProgress(state, 'craft', recipeId);

  return (
    <ActionCard
      titleId={`recipe-${recipeId}`}
      title={def.name}
      art={{ kind: 'cards', id: recipeId, icon: recipeIcon(def.output.itemId) ?? 'hammer' }}
      meta={`${liveSeconds(durationMs, 'elapsed')} · +${def.skillExp} XP · +${def.characterExp} Char XP`}
      details={
        <>
          {def.inputs.map((input) => {
            const have = countItem(state.inventory, input.itemId);
            return (
              <span key={input.itemId} className={`chip ${have >= input.quantity ? 'chip-ok' : 'chip-missing'}`}>
                {`${itemText(input.itemId)} ${have}/${input.quantity}`}
              </span>
            );
          })}
          <span className="meta">→ {`${def.output.quantity > 1 ? `${def.output.quantity}× ` : ''}${itemText(def.output.itemId)}`}</span>
        </>
      }
      status={mine ? <StatusChip text={state.activity.status === 'running' ? 'Active' : 'Paused'} tone={state.activity.status === 'running' ? 'active' : 'gold'} /> : null}
      active={mine}
      progress={progress}
      startLabel="Start"
      startAriaLabel={`Start ${def.name}`}
      disabled={disabled || block !== null}
      onStart={() => onStart(recipeId, 'once')}
      onRepeat={() => onStart(recipeId, 'repeat_until_stop')}
      queue={{
        disabled: disabled || state.queue.entries.length >= RULES.queueMaxEntries,
        onQueue: () => onEnqueue('craft', recipeId, 'once'),
      }}
      reason={block && block !== 'busy' && block !== 'missing_inputs' ? reasonText(block) : null}
    />
  );
}

export function GatherSkillPage(props: CommonProps & {
  skill: GatherSkill;
  onStart: (nodeId: NodeId, repeat: RepeatMode) => void;
}) {
  const { state, skill } = props;
  const nodeIds = NODE_IDS.filter((id) => CONTENT.nodes[id].skill === skill);
  return (
    <>
      <SkillHeader state={state} track={skill} note="Repeat keeps going, waiting for respawns, until you press Stop." />
      <div className="action-grid">
        {nodeIds.map((nodeId) => (
          <GatherCard key={nodeId} {...props} nodeId={nodeId} />
        ))}
      </div>
    </>
  );
}

export function ProductionSkillPage(props: CommonProps & {
  skill: ProductionSkill;
  onStart: (recipeId: RecipeId, repeat: RepeatMode) => void;
}) {
  const { state, skill } = props;
  const recipeIds = RECIPE_IDS.filter((id) => CONTENT.recipes[id].skill === skill);
  return (
    <>
      <SkillHeader state={state} track={skill} note="Uses materials from your bag, never from Home Storage." />
      <div className="action-grid">
        {recipeIds.map((recipeId) => (
          <RecipeCard key={recipeId} {...props} recipeId={recipeId} />
        ))}
      </div>
    </>
  );
}
