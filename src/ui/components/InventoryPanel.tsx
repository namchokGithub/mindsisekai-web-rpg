import { useState } from 'react';
import { P0_DEFINITIONS } from '../../core/definitions';
import type { InventoryState } from '../../core/types';

interface InventoryPanelProps {
  inventory: InventoryState;
  disabled?: boolean;
  onDiscard: (slotIndex: number, quantity: number) => void;
}

export function InventoryPanel({ inventory, disabled = false, onDiscard }: InventoryPanelProps) {
  const [confirmSlot, setConfirmSlot] = useState<number | null>(null);
  const [discardQty, setDiscardQty] = useState<number>(1);

  return (
    <section className="card">
      <h2>Inventory ({P0_DEFINITIONS.inventorySlotCount} Slots)</h2>
      <div className="inventory-grid">
        {inventory.slots.map((slot, index) => (
          <div key={index} className="inventory-slot">
            <span className="meta">Slot {index + 1}</span>
            {slot ? (
              <div>
                <strong>
                  {slot.itemId === P0_DEFINITIONS.oreItemId
                    ? P0_DEFINITIONS.oreItemName
                    : slot.itemId}
                </strong>
                <div>
                  {slot.quantity} / {P0_DEFINITIONS.inventoryStackLimit}
                </div>
                {confirmSlot === index ? (
                  <div className="button-row">
                    <input
                      type="number"
                      aria-label={`Discard quantity slot ${index + 1}`}
                      min={1}
                      max={slot.quantity}
                      value={Math.min(Math.max(1, discardQty), slot.quantity)}
                      disabled={disabled}
                      onChange={(e) => setDiscardQty(Number(e.target.value))}
                      style={{ width: '60px' }}
                    />
                    <button
                      type="button"
                      className="btn-danger"
                      disabled={disabled}
                      onClick={() => {
                        const qty = Math.min(Math.max(1, Math.floor(discardQty)), slot.quantity);
                        onDiscard(index, qty);
                        setConfirmSlot(null);
                      }}
                    >
                      Confirm Discard
                    </button>
                    <button type="button" onClick={() => setConfirmSlot(null)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="button-row">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setDiscardQty(1);
                        setConfirmSlot(index);
                      }}
                    >
                      Discard
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <span className="empty-slot">Empty</span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
