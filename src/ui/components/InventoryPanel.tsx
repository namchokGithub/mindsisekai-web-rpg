import { useRef, useState } from 'react';
import { CONTENT } from '../../core/content';
import type { CharacterStats } from '../../core/modifiers';
import type { InventoryItem, InventoryState } from '../../core/types';
import {
  BAG_DRAG_MIME,
  canAcceptDrag,
  readDroppedSlotIndex,
  sortIndexedSlots,
  startSlotDrag,
  STORAGE_DRAG_MIME,
  type InventorySortKey,
  type TransferPreset,
} from '../drag';
import { itemIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';
import { BagItemDetail, type BagItemActions } from './BagItemDetail';

interface InventoryPanelProps extends BagItemActions {
  inventory: InventoryState;
  disabled?: boolean;
  canEquip?: boolean;
  canUseConsumable?: boolean;
  transferPreset?: TransferPreset;
  onChangeTransferPreset?: (preset: TransferPreset) => void;
  onWithdraw?: (storageSlotIndex: number) => void;
  /** Stats now and with this bag item equipped. */
  equipPreview?: (slotIndex: number) => { before: CharacterStats; after: CharacterStats } | null;
}

/** Identifies what is in a slot, so a selection never silently moves on to a different item. */
function itemKey(slot: InventoryItem): string {
  return slot.kind === 'equipment' ? slot.instanceId : slot.itemId;
}

export function InventoryPanel({
  inventory,
  disabled = false,
  canEquip = true,
  canUseConsumable = true,
  transferPreset = 'max',
  onChangeTransferPreset,
  onWithdraw,
  equipPreview,
  ...actions
}: InventoryPanelProps) {
  const { onDeposit } = actions;
  const sectionRef = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<{ index: number; key: string } | null>(null);
  const [draggingSlot, setDraggingSlot] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [sortBy, setSortBy] = useState<InventorySortKey>('slot');

  const selectedSlot = selected ? inventory.slots[selected.index] : null;
  const detail = selected && selectedSlot && itemKey(selectedSlot) === selected.key ? { ...selected, slot: selectedSlot } : null;

  const used = inventory.slots.filter((slot) => slot !== null).length;

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label="Bag"
      className="card drop-zone bag-panel"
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
            {used}/{inventory.slots.length} slots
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
      {dropActive && (
        <div className="drop-hint">
          Drop to withdraw to Bag ({transferPreset === 'max' ? 'Max' : `up to ${transferPreset}`})
        </div>
      )}
      <div className="bag-grid">
        {sortIndexedSlots(inventory.slots, sortBy).map(({ slot, index }) => {
          if (!slot) {
            return (
              <div key={index} className="bag-cell" data-empty="true">
                <span className="visually-hidden">Empty</span>
              </div>
            );
          }
          const icon = itemIcon(slot.itemId);
          const canDrag = !disabled && Boolean(onDeposit);
          const select = () => setSelected({ index, key: itemKey(slot) });
          return (
            // The wrapper takes the drag and the clicks: Firefox cannot start a drag from a <button>.
            <div
              key={index}
              className="bag-cell"
              data-selected={detail?.index === index}
              data-dragging={draggingSlot === index || undefined}
              draggable={canDrag}
              onClick={select}
              onDragStart={(e) => {
                startSlotDrag(e.dataTransfer, BAG_DRAG_MIME, index);
                setDraggingSlot(index);
                select();
              }}
              onDragEnd={() => setDraggingSlot(null)}
              title={CONTENT.items[slot.itemId]?.name ?? slot.itemId}
            >
              <button type="button" aria-pressed={detail?.index === index}>
                {icon && <PixelIcon name={icon} scale={3} />}
                <span className="visually-hidden">{CONTENT.items[slot.itemId]?.name ?? slot.itemId}</span>
                <span className="bag-cell-qty num">
                  {slot.kind === 'stack' ? slot.quantity : `+${slot.enhancementLevel ?? 0}`}
                </span>
              </button>
            </div>
          );
        })}
      </div>
      {detail && (
        <BagItemDetail
          key={`${detail.index}:${detail.key}`}
          slot={detail.slot}
          index={detail.index}
          disabled={disabled}
          canEquip={canEquip}
          canUseConsumable={canUseConsumable}
          transferPreset={transferPreset}
          onChangeTransferPreset={onChangeTransferPreset}
          equipPreview={equipPreview}
          onFocusLost={() => sectionRef.current?.focus({ preventScroll: true })}
          {...actions}
        />
      )}
    </section>
  );
}
