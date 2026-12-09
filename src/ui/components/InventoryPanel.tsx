import { useState } from 'react';
import { CONTENT, RULES } from '../../core/content';
import type { InventoryState } from '../../core/types';
import {
  BAG_DRAG_MIME,
  canAcceptDrag,
  readDroppedSlotIndex,
  resolveTransferQty,
  sortIndexedSlots,
  startSlotDrag,
  STORAGE_DRAG_MIME,
  TRANSFER_PRESETS,
  type InventorySortKey,
  type TransferPreset,
} from '../drag';
import { itemIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface InventoryPanelProps {
  inventory: InventoryState;
  disabled?: boolean;
  canEquip?: boolean;
  canUseConsumable?: boolean;
  transferPreset?: TransferPreset;
  onChangeTransferPreset?: (preset: TransferPreset) => void;
  onDiscard: (slotIndex: number, quantity: number) => void;
  onEquip?: (slotIndex: number) => void;
  onUseItem?: (slotIndex: number) => void;
  onDeposit?: (slotIndex: number, quantity?: number) => void;
  onWithdraw?: (storageSlotIndex: number) => void;
  onEnhanceBag?: (slotIndex: number) => void;
}

export function InventoryPanel({
  inventory,
  disabled = false,
  canEquip = true,
  canUseConsumable = true,
  transferPreset = 'max',
  onChangeTransferPreset,
  onDiscard,
  onEquip,
  onUseItem,
  onDeposit,
  onWithdraw,
  onEnhanceBag,
}: InventoryPanelProps) {
  const [confirmSlot, setConfirmSlot] = useState<number | null>(null);
  const [discardQty, setDiscardQty] = useState<number>(1);
  const [draggingSlot, setDraggingSlot] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [sortBy, setSortBy] = useState<InventorySortKey>('slot');

  const used = inventory.slots.filter((slot) => slot !== null).length;

  return (
    <section
      className="card drop-zone"
      data-drop-target={dropActive}
      onDragOver={(e) => {
        if (disabled || !onWithdraw || !canAcceptDrag(e.dataTransfer, STORAGE_DRAG_MIME)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!dropActive) setDropActive(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDropActive(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDropActive(false);
        if (disabled || !onWithdraw) return;
        const storageSlotIndex = readDroppedSlotIndex(e.dataTransfer, STORAGE_DRAG_MIME);
        if (storageSlotIndex !== null) {
          onWithdraw(storageSlotIndex);
        }
      }}
    >
      <div className="card-head">
        <h2>Bag</h2>
        <div className="split-presets">
          <span className="num meta">
            {used}/{RULES.inventorySlotCount} slots
          </span>
          <select
            className="sort-select"
            aria-label="Sort Bag"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as InventorySortKey)}
          >
            <option value="slot">Sort: Default</option>
            <option value="name">Sort: Name</option>
            <option value="amount">Sort: Amount</option>
            <option value="type">Sort: Type</option>
          </select>
        </div>
      </div>
      {onDeposit && onChangeTransferPreset && (
        <div
          className="split-presets"
          role="group"
          aria-label="Bag transfer split amount"
          style={{ marginBottom: 'var(--space-2)' }}
        >
          <span className="meta">Split:</span>
          {TRANSFER_PRESETS.map((preset) => (
            <button
              key={String(preset)}
              type="button"
              className={`btn-sm${transferPreset === preset ? ' btn-primary' : ''}`}
              aria-pressed={transferPreset === preset}
              disabled={disabled}
              onClick={() => onChangeTransferPreset(preset)}
            >
              {preset === 'max' ? 'Max' : preset}
            </button>
          ))}
        </div>
      )}
      {dropActive && (
        <div className="drop-hint">
          Drop to withdraw to Bag ({transferPreset === 'max' ? 'Max' : `up to ${transferPreset}`})
        </div>
      )}
      <div className="inventory-grid">
        {sortIndexedSlots(inventory.slots, sortBy).map(({ slot, index }) => {
          const maxQty = slot?.kind === 'stack' ? slot.quantity : 1;
          const canDrag = !disabled && Boolean(onDeposit) && slot !== null && confirmSlot !== index;
          return (
          <div
            key={index}
            className="inventory-slot"
            data-empty={slot === null}
            data-draggable={canDrag || undefined}
            data-dragging={draggingSlot === index || undefined}
            draggable={canDrag}
            onDragStart={(e) => {
              if (!canDrag) return;
              startSlotDrag(e.dataTransfer, BAG_DRAG_MIME, index);
              setDraggingSlot(index);
            }}
            onDragEnd={() => setDraggingSlot(null)}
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
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onDeposit(index, resolveTransferQty(slot, transferPreset))}
                      >
                        {transferPreset !== 'max' && slot.kind === 'stack' && slot.quantity > 1
                          ? `Store ${resolveTransferQty(slot, transferPreset)}`
                          : 'Store'}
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
