import { useState } from 'react';
import { CONTENT, RULES } from '../../core/content';
import type { InventoryState } from '../../core/types';

interface InventoryPanelProps {
  inventory: InventoryState;
  disabled?: boolean;
  canEquip?: boolean;
  onDiscard: (slotIndex: number, quantity: number) => void;
  onEquip?: (slotIndex: number) => void;
}

export function InventoryPanel({
  inventory,
  disabled = false,
  canEquip = true,
  onDiscard,
  onEquip,
}: InventoryPanelProps) {
  const [confirmSlot, setConfirmSlot] = useState<number | null>(null);
  const [discardQty, setDiscardQty] = useState<number>(1);

  return (
    <section className="card">
      <h2>Inventory ({RULES.inventorySlotCount} Slots)</h2>
      <div className="inventory-grid">
        {inventory.slots.map((slot, index) => {
          const maxQty = slot?.kind === 'stack' ? slot.quantity : 1;
          return (
          <div key={index} className="inventory-slot">
            <span className="meta">Slot {index + 1}</span>
            {slot ? (
              <div>
                <strong>{CONTENT.items[slot.itemId]?.name ?? slot.itemId}</strong>
                <div>
                  {slot.kind === 'stack'
                    ? `${slot.quantity} / ${RULES.materialStackLimit}`
                    : `Equipment (${slot.instanceId})`}
                </div>
                {confirmSlot === index ? (
                  <div className="button-row">
                    {slot.kind === 'stack' && (
                      <input
                        type="number"
                        aria-label={`Discard quantity slot ${index + 1}`}
                        min={1}
                        max={maxQty}
                        value={Math.min(Math.max(1, discardQty), maxQty)}
                        disabled={disabled}
                        onChange={(e) => setDiscardQty(Number(e.target.value))}
                        style={{ width: '60px' }}
                      />
                    )}
                    <button
                      type="button"
                      className="btn-danger"
                      disabled={disabled}
                      onClick={() => {
                        const qty =
                          slot.kind === 'stack'
                            ? Math.min(Math.max(1, Math.floor(discardQty)), maxQty)
                            : 1;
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
                    {slot.kind === 'equipment' && onEquip && (
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={disabled || !canEquip}
                        onClick={() => onEquip(index)}
                      >
                        Equip
                      </button>
                    )}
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
          );
        })}
      </div>
    </section>
  );
}
