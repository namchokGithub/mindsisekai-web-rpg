import { CONTENT, type RecipeId } from '../../core/content';
import { countItem } from '../../core/inventory';
import { explainStartBlock } from '../../core/requirements';
import type { GameState, RepeatMode } from '../../core/types';
import { itemText, reasonText, seconds, skillText } from '../labels';
import { recipeIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface CraftingPanelProps {
  state: GameState;
  disabled?: boolean;
  onStartCraft: (recipeId: RecipeId, repeat: RepeatMode) => void;
  /** Show only this skill's recipes (skill pages); omit for all. */
  skill?: 'smithing' | 'crafting' | 'cooking' | 'alchemy';
}

const RECIPE_IDS: readonly RecipeId[] = [
  'smelt_iron_ingot',
  'craft_iron_pickaxe',
  'craft_iron_axe',
  'craft_iron_sword',
  'cook_grilled_fish',
  'brew_healing_potion',
];

export function CraftingPanel({ state, disabled = false, onStartCraft, skill }: CraftingPanelProps) {
  const { activity } = state;
  const recipeIds = skill ? RECIPE_IDS.filter((id) => CONTENT.recipes[id].skill === skill) : RECIPE_IDS;

  return (
    <section className="card">
      <div className="card-head">
        <h2>{skill ? skillText(skill) : 'Crafting & Smithing'}</h2>
        <span className="meta">Uses materials from your bag</span>
      </div>
      <div className="list">
        {recipeIds.map((recipeId) => {
          const def = CONTENT.recipes[recipeId];
          const blockReason = explainStartBlock(state, { kind: 'craft', recipeId });
          const isActive =
            activity.kind === 'craft' && activity.status !== 'idle' && activity.targetId === recipeId;
          const startDisabled = disabled || blockReason !== null;

          return (
            <div key={recipeId} className="row has-icon" data-active={isActive}>
              <PixelIcon name={recipeIcon(def.output.itemId) ?? 'hammer'} scale={3} />
              <div>
                <div className="row-title" id={`recipe-${recipeId}`}>
                  {def.name}
                </div>
                <div className="row-sub">
                  <span className="chip">{skillText(def.skill)}</span>
                  <span className="num">{seconds(def.baseDurationMs)}</span>
                  {def.inputs.map((input) => {
                    const have = countItem(state.inventory, input.itemId);
                    return (
                      <span
                        key={input.itemId}
                        className={`chip ${have >= input.quantity ? 'chip-ok' : 'chip-missing'}`}
                      >
                        {`${itemText(input.itemId)} ${have}/${input.quantity}`}
                      </span>
                    );
                  })}
                  {isActive && <span className="chip chip-active">Active</span>}
                </div>
              </div>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn-primary"
                  aria-label={`Start ${def.name}`}
                  disabled={startDisabled}
                  onClick={() => onStartCraft(recipeId, 'once')}
                >
                  Start
                </button>
                <button
                  type="button"
                  aria-describedby={`recipe-${recipeId}`}
                  disabled={startDisabled}
                  onClick={() => onStartCraft(recipeId, 'repeat_until_stop')}
                >
                  Repeat
                </button>
              </div>
              {blockReason && blockReason !== 'busy' && blockReason !== 'missing_inputs' && (
                <p className="reason">{reasonText(blockReason)}</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
