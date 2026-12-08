import { CONTENT, RULES } from '../../core/content';
import { getDayPhase } from '../../core/farming';
import { countItem } from '../../core/inventory';
import type { GameState } from '../../core/types';

interface HomePanelProps {
  state: GameState;
  disabled?: boolean;
  onPlant: (plotId: number) => void;
  onHarvest: (plotId: number) => void;
  onWithdraw: (storageSlotIndex: number) => void;
  onUpgradeForge: () => void;
}

export function HomePanel({
  state,
  disabled = false,
  onPlant,
  onHarvest,
  onWithdraw,
  onUpgradeForge,
}: HomePanelProps) {
  const busy = state.activity.status !== 'idle' || state.encounter !== null;
  const seeds = countItem(state.inventory, 'wheat_seed');
  const ingots = countItem(state.inventory, 'iron_ingot');
  const dayPhase = getDayPhase(state.worldTime.elapsedMs);

  return (
    <section className="card">
      <div className="row-between">
        <h2>Home &amp; Farming</h2>
        <span className="meta">World Phase: {dayPhase}</span>
      </div>

      <div className="subcard">
        <div className="row-between">
          <strong>Forge Station: Lv {state.home.forgeLevel} / {RULES.forgeMaxLevel}</strong>
          {state.home.forgeLevel < RULES.forgeMaxLevel && (
            <button
              type="button"
              className="btn-primary"
              disabled={disabled || busy || ingots < 2}
              onClick={onUpgradeForge}
            >
              Upgrade Forge (2 Iron Ingot)
            </button>
          )}
        </div>
      </div>

      <div className="subcard">
        <strong>Farm Plots (Seeds in bag: {seeds})</strong>
        {state.home.plots.map((plot) => (
          <div key={plot.plotId} className="row-between" style={{ marginTop: 6 }}>
            <span>
              Plot {plot.plotId + 1}: <strong>{plot.status}</strong>
              {plot.status === 'growing'
                ? ` (${(plot.growthRemainingMs / 1000).toFixed(1)}s)`
                : ''}
            </span>
            {plot.status === 'empty' && (
              <button
                type="button"
                disabled={disabled || seeds < 1}
                onClick={() => onPlant(plot.plotId)}
              >
                Plant Wheat
              </button>
            )}
            {plot.status === 'ready' && (
              <button
                type="button"
                className="btn-primary"
                disabled={disabled || busy}
                onClick={() => onHarvest(plot.plotId)}
              >
                Harvest
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="subcard">
        <strong>Home Storage ({RULES.homeStorageSlotCount} Slots)</strong>
        <div className="inventory-grid" style={{ marginTop: 8 }}>
          {state.home.storage.slots.map((slot, idx) => (
            <div key={idx} className="inventory-slot">
              <span className="meta">Box {idx + 1}</span>
              {slot ? (
                <div>
                  <strong>{CONTENT.items[slot.itemId]?.name ?? slot.itemId}</strong>
                  <div>
                    {slot.kind === 'stack'
                      ? `${slot.quantity} / ${RULES.materialStackLimit}`
                      : `${slot.rarity ?? 'common'} +${slot.enhancementLevel ?? 0}`}
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onWithdraw(idx)}
                  >
                    Withdraw
                  </button>
                </div>
              ) : (
                <span className="empty-slot">Empty Box</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
