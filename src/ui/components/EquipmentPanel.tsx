import { CONTENT, type EquipSlot } from '../../core/content';
import type { GameState } from '../../core/types';

interface EquipmentPanelProps {
  state: GameState;
  disabled?: boolean;
  onUnequip: (slot: EquipSlot) => void;
}

const SLOTS: readonly EquipSlot[] = ['weapon', 'pickaxe', 'axe'];

export function EquipmentPanel({ state, disabled = false, onUnequip }: EquipmentPanelProps) {
  const busy = state.activity.status !== 'idle' || state.encounter !== null;

  return (
    <section className="card">
      <h2>Equipment</h2>
      {SLOTS.map((slot) => {
        const eq = state.equipment[slot];
        return (
          <div key={slot} className="row-between subcard">
            <span>
              <strong style={{ textTransform: 'capitalize' }}>{slot}:</strong>{' '}
              {eq ? `${CONTENT.items[eq.itemId].name} (${eq.instanceId})` : 'None'}
            </span>
            {eq && (
              <button
                type="button"
                disabled={disabled || busy}
                onClick={() => onUnequip(slot)}
              >
                Unequip
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
