import { useState } from 'react';
import { CONTENT, RULES } from '../../core/content';
import type { InventoryState } from '../../core/types';
import { itemIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface InventoryPanelProps {
  inventory: InventoryState;
  disabled?: boolean;
  canEquip?: boolean;
  canUseConsumable?: boolean;
  onDiscard: (slotIndex: number, quantity: number) => void;
  onEquip?: (slotIndex: number) => void;
  onUseItem?: (slotIndex: number) => void;
  onDeposit?: (slotIndex: number) => void;
  onEnhanceBag?: (slotIndex: number) => void;
}

export function InventoryPanel({
  inventory,
  disabled = false,
  canEquip = true,
  canUseConsumable = true,
  onDiscard,
  onEquip,
  onUseItem,
  onDeposit,
  onEnhanceBag,
}: InventoryPanelProps) {
  const [confirmSlot, setConfirmSlot] = useState<number | null>(null);
  const [discardQty, setDiscardQty] = useState<number>(1);

  const used = inventory.slots.filter((slot) => slot !== null).length;

  return (
    <section className="card">
      <div className="card-head">
        <h2>Bag</h2>
        <span className="num meta">
          {used}/{RULES.inventorySlotCount} slots
        </span>
      </div>
      <div className="inventory-grid">
        {inventory.slots.map((slot, index) => {
          const maxQty = slot?.kind === 'stack' ? slot.quantity : 1;
          return (
          <div
            key={index}
            className="inventory-slot"
            data-empty={slot === null}
            aria-label={`Bag slot ${index + 1}`}
            role="group"
          >
            {slot ? (
              <>
                {itemIcon(slot.itemId) && <PixelIcon name={itemIcon(slot.itemId)!} scale={2} />}
                <strong className="slot-name">{CONTENT.items[slot.itemId]?.name ?? slot.itemId}</strong>
                <div className="slot-qty">
                  {slot.kind === 'stack'
                    ? `${slot.quantity} / ${RULES.materialStackLimit}`
                    : `${slot.rarity ?? 'common'}${slot.affixId ? ` · ${slot.affixId.replace(/_/g, ' ')}` : ''} · +${slot.enhancementLevel ?? 0}`}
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
                    {slot.kind === 'equipment' && onEnhanceBag && (
                      <button
                        type="button"
                        disabled={disabled || !canEquip}
                        onClick={() => onEnhanceBag(index)}
                      >
                        Enhance
                      </button>
                    )}
                    {slot.kind === 'stack' &&
                      CONTENT.items[slot.itemId]?.kind === 'consumable' &&
                      onUseItem && (
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={disabled || !canUseConsumable}
                          onClick={() => onUseItem(index)}
                        >
                          Use
                        </button>
                      )}
                    {onDeposit && (
                      <button type="button" disabled={disabled} onClick={() => onDeposit(index)}>
                        Store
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
              </>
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
