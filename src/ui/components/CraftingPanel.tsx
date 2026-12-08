import { CONTENT, type RecipeId } from '../../core/content';
import { countItem } from '../../core/inventory';
import { explainStartBlock } from '../../core/requirements';
import type { GameState, RepeatMode } from '../../core/types';

interface CraftingPanelProps {
  state: GameState;
  disabled?: boolean;
  onStartCraft: (recipeId: RecipeId, repeat: RepeatMode) => void;
  onToggleRepeat: (repeat: RepeatMode) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

const RECIPE_IDS: readonly RecipeId[] = [
  'smelt_iron_ingot',
  'craft_iron_pickaxe',
  'craft_iron_axe',
  'craft_iron_sword',
  'cook_grilled_fish',
  'brew_healing_potion',
];

export function CraftingPanel({
  state,
  disabled = false,
  onStartCraft,
  onToggleRepeat,
  onPause,
  onResume,
  onStop,
}: CraftingPanelProps) {
  const { activity } = state;
  const isCrafting = activity.kind === 'craft' && activity.status !== 'idle';
  const durationMs = isCrafting ? activity.durationMs : 0;

  return (
    <section className="card">
      <h2>Crafting &amp; Smithing</h2>
      {RECIPE_IDS.map((recipeId) => {
        const def = CONTENT.recipes[recipeId];
        const blockReason = explainStartBlock(state, { kind: 'craft', recipeId });
        const inputsText = def.inputs
          .map(
            (i) =>
              `${CONTENT.items[i.itemId].name}: ${countItem(state.inventory, i.itemId)}/${i.quantity}`
          )
          .join(', ');

        return (
          <div key={recipeId} className="subcard">
            <div className="row-between">
              <strong>{def.name}</strong>
              <span className="meta">{(def.baseDurationMs / 1000).toFixed(1)}s</span>
            </div>
            <div className="meta">Inputs: {inputsText}</div>
            <div className="button-row">
              <button
                type="button"
                className="btn-primary"
                disabled={disabled || blockReason !== null}
                onClick={() => onStartCraft(recipeId, 'once')}
              >
                {def.name}
              </button>
              <button
                type="button"
                disabled={disabled || blockReason !== null}
                onClick={() => onStartCraft(recipeId, 'repeat_until_stop')}
              >
                Repeat
              </button>
              {blockReason && <span className="meta">({blockReason})</span>}
            </div>
          </div>
        );
      })}

      {isCrafting && (
        <div className="progress-block">
          <div className="row-between">
            <span>
              Crafting: {activity.targetId} ({activity.status})
            </span>
            <span>
              {activity.elapsedMs} / {durationMs} ms
            </span>
          </div>
          <progress value={activity.elapsedMs} max={durationMs} />
          <span className="meta">
            {activity.repeat === 'repeat_until_stop' ? `Repeat #${activity.cycleIndex + 1}` : 'Once'}
          </span>
          <div className="button-row">
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                onToggleRepeat(activity.repeat === 'once' ? 'repeat_until_stop' : 'once')
              }
            >
              {activity.repeat === 'once' ? 'Enable Craft Repeat' : 'Switch Craft to Once'}
            </button>
            {activity.status === 'running' && (
              <button type="button" disabled={disabled} onClick={onPause}>
                Pause Craft
              </button>
            )}
            {activity.status === 'paused' && (
              <button type="button" className="btn-primary" disabled={disabled} onClick={onResume}>
                Resume Craft
              </button>
            )}
            <button type="button" className="btn-danger" disabled={disabled} onClick={onStop}>
              Stop Craft
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
