import { CONTENT, type EquipSlot } from '../../core/content';
import type { GameState } from '../../core/types';

interface EquipmentPanelProps {
  state: GameState;
  disabled?: boolean;
  onUnequip: (slot: EquipSlot) => void;
  onEnhanceEquipped?: (slot: EquipSlot) => void;
}

const SLOTS: readonly EquipSlot[] = ['weapon', 'pickaxe', 'axe'];

export function EquipmentPanel({
  state,
  disabled = false,
  onUnequip,
  onEnhanceEquipped,
}: EquipmentPanelProps) {
  const busy = state.activity.status !== 'idle' || state.encounter !== null;

  return (
    <section className="card">
      <h2>Equipment</h2>
      {SLOTS.map((slot) => {
        const eq = state.equipment[slot];
        return (
          <div key={slot} className="row-between subcard" style={{ marginTop: 'var(--space-2)' }}>
            <span>
              <span className="meta" style={{ textTransform: 'capitalize' }}>{slot}</span>{' '}
              {eq ? (
                <strong>
                  {CONTENT.items[eq.itemId].name}
                  {eq.enhancementLevel ? ` +${eq.enhancementLevel}` : ''}
                </strong>
              ) : (
                <span className="meta">— empty —</span>
              )}
            </span>
            {eq && (
              <div className="button-row" style={{ marginTop: 0 }}>
                {onEnhanceEquipped && (
                  <button
                    type="button"
                    className="btn-sm"
                    disabled={disabled || busy}
                    onClick={() => onEnhanceEquipped(slot)}
                  >
                    Enhance
                  </button>
                )}
                <button
                  type="button"
                  className="btn-sm"
                  disabled={disabled || busy}
                  onClick={() => onUnequip(slot)}
                >
                  Unequip
                </button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
