import { useState } from 'react';
import { getBagUpgradeInfo } from '../../core/bag';
import { CONTENT, RULES } from '../../core/content';
import { getDayPhase } from '../../core/farming';
import { countItem } from '../../core/inventory';
import type { GameState } from '../../core/types';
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
import { seconds } from '../labels';
import { itemIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';
import { Bar } from './Bar';

interface HomePanelProps {
  state: GameState;
  disabled?: boolean;
  transferPreset: TransferPreset;
  onChangeTransferPreset: (preset: TransferPreset) => void;
  onPlant: (plotId: number) => void;
  onHarvest: (plotId: number) => void;
  onDeposit?: (bagSlotIndex: number, quantity?: number) => void;
  onWithdraw: (storageSlotIndex: number, quantity?: number) => void;
  onUpgradeForge: () => void;
  onUpgradeBag: () => void;
}

const PLOT_STATUS: Record<string, { text: string; chip: string }> = {
  empty: { text: 'Empty', chip: 'chip' },
  growing: { text: 'Growing', chip: 'chip chip-active' },
  ready: { text: 'Ready', chip: 'chip chip-ok' },
};

export function HomePanel({
  state,
  disabled = false,
  transferPreset,
  onChangeTransferPreset,
  onPlant,
  onHarvest,
  onDeposit,
  onWithdraw,
  onUpgradeForge,
  onUpgradeBag,
}: HomePanelProps) {
  const [draggingSlot, setDraggingSlot] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [sortBy, setSortBy] = useState<InventorySortKey>('slot');
  const busy = state.activity.status !== 'idle' || state.encounter !== null;
  const seeds = countItem(state.inventory, 'wheat_seed');
  const ingots = countItem(state.inventory, 'iron_ingot');
  const dayPhase = getDayPhase(state.worldTime.elapsedMs);
  const forgeMaxed = state.home.forgeLevel >= RULES.forgeMaxLevel;
  const bag = getBagUpgradeInfo(state);
  const bagNeeds = bag.cost
    ? [
        { key: 'gold', label: 'Gold', have: state.wallet.gold, need: bag.cost.gold },
        ...bag.cost.items.map((req) => ({
          key: req.itemId,
          label: CONTENT.items[req.itemId]?.name ?? req.itemId,
          have: countItem(state.inventory, req.itemId),
          need: req.quantity,
        })),
      ]
    : [];
  const canUpgradeBag = bag.cost !== null && bagNeeds.every((n) => n.have >= n.need);

  return (
    <section className="card">
      <div className="card-head">
        <h2>Home &amp; Farming</h2>
        <span className="chip">{dayPhase}</span>
      </div>

      <div className="list">
        <div className="row has-icon">
          <PixelIcon name="hammer" scale={2} />
          <div>
            <div className="row-title">
              Forge Lv {state.home.forgeLevel} / {RULES.forgeMaxLevel}
            </div>
            {!forgeMaxed && (
              <div className="row-sub">
                <span className={`chip ${ingots >= 2 ? 'chip-ok' : 'chip-missing'}`}>
                  {`Iron Ingot ${ingots}/2`}
                </span>
              </div>
            )}
          </div>
          <div className="row-actions">
            {!forgeMaxed && (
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
        <div className="row has-icon">
          <PixelIcon name="coin_bag" scale={2} />
          <div>
            <div className="row-title">
              Bag {bag.slots} slots
              {bag.nextSlots === null ? ' (max)' : ` → ${bag.nextSlots}`}
            </div>
            <div className="row-sub">
              {bagNeeds.map((n) => (
                <span key={n.key} className={`chip ${n.have >= n.need ? 'chip-ok' : 'chip-missing'}`}>
                  {`${n.label} ${n.have}/${n.need}`}
                </span>
              ))}
              <span className="meta">Kept after rebirth</span>
            </div>
          </div>
          <div className="row-actions">
            {bag.nextSlots !== null && (
              <button
                type="button"
                className="btn-primary"
                disabled={disabled || busy || !canUpgradeBag}
                onClick={onUpgradeBag}
              >
                Upgrade Bag
              </button>
            )}
          </div>
        </div>
      </div>

      <h3 style={{ marginTop: 'var(--space-4)' }}>Farm Plots</h3>
      <p className="meta" style={{ margin: 0 }}>
        Wheat seeds in bag: <strong className="num">{seeds}</strong> · Crops grow on world time, even
        while you do other things.
      </p>
      <div className="list" style={{ marginTop: 'var(--space-2)' }}>
        {state.home.plots.map((plot) => {
          const status = PLOT_STATUS[plot.status] ?? { text: plot.status, chip: 'chip' };
          const growTotal = RULES.wheatGrowthMs;
          return (
            <div key={plot.plotId} className="row has-icon" data-active={plot.status === 'ready'}>
              <PixelIcon name={plot.status === 'empty' ? 'wheat_seed' : 'wheat'} scale={2} />
              <div>
                <div className="row-title">Plot {plot.plotId + 1}</div>
                <div className="row-sub">
                  <span className={status.chip}>{status.text}</span>
                  {plot.status === 'growing' && <span>{seconds(plot.growthRemainingMs)} left</span>}
                </div>
                {plot.status === 'growing' && growTotal > 0 && (
                  <div style={{ marginTop: 6 }}>
                    <Bar value={growTotal - plot.growthRemainingMs} max={growTotal} tone="exp" />
                  </div>
                )}
              </div>
              <div className="row-actions">
                {plot.status === 'empty' && (
                  <button type="button" disabled={disabled || seeds < 1} onClick={() => onPlant(plot.plotId)}>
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
            </div>
          );
        })}
      </div>

      <div className="row-between" style={{ marginTop: 'var(--space-4)', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
        <h3 style={{ margin: 0 }}>
          Home Storage{' '}
          <span className="num meta">
            {state.home.storage.slots.filter((s) => s !== null).length} stored · Unlimited
          </span>
        </h3>
        <div className="split-presets" role="group" aria-label="Transfer split amount">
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
          <select
            className="sort-select"
            aria-label="Sort Home Storage"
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
      <p className="meta" style={{ margin: '6px 0 0' }}>
        Stored items are safe but are never used by recipes — withdraw them to your bag first.
        {onDeposit && ' Drag items between Bag and Storage or use the buttons.'}
      </p>
      <div
        className="drop-zone"
        data-drop-target={dropActive}
        onDragOver={(e) => {
          if (disabled || !onDeposit || !canAcceptDrag(e.dataTransfer, BAG_DRAG_MIME)) return;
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
          if (disabled || !onDeposit) return;
          const bagSlotIndex = readDroppedSlotIndex(e.dataTransfer, BAG_DRAG_MIME);
          if (bagSlotIndex !== null) {
            const qty = resolveTransferQty(state.inventory.slots[bagSlotIndex], transferPreset);
            onDeposit(bagSlotIndex, qty);
          }
        }}
      >
        {dropActive && (
          <div className="drop-hint">
            Drop to store in Home Storage ({transferPreset === 'max' ? 'Max' : `up to ${transferPreset}`})
          </div>
        )}
        <div className="inventory-grid" style={{ marginTop: 'var(--space-2)' }}>
          {sortIndexedSlots(state.home.storage.slots, sortBy).map(({ slot, index: idx }) => {
            const canDrag = !disabled && slot !== null;
            const moveQty = resolveTransferQty(slot, transferPreset);
            return (
              <div
                key={idx}
                className="inventory-slot"
                data-empty={slot === null}
                data-draggable={canDrag || undefined}
                data-dragging={draggingSlot === idx || undefined}
                draggable={canDrag}
                onDragStart={(e) => {
                  if (!canDrag) return;
                  startSlotDrag(e.dataTransfer, STORAGE_DRAG_MIME, idx);
                  setDraggingSlot(idx);
                }}
                onDragEnd={() => setDraggingSlot(null)}
                role="group"
                aria-label={`Storage box ${idx + 1}`}
              >
                {slot ? (
                  <>
                    {itemIcon(slot.itemId) && <PixelIcon name={itemIcon(slot.itemId)!} scale={2} />}
                    <strong className="slot-name">
                      {CONTENT.items[slot.itemId]?.name ?? slot.itemId}
                    </strong>
                    <div className="slot-qty">
                      {slot.kind === 'stack'
                        ? `${slot.quantity} / ${RULES.materialStackLimit}`
                        : `${slot.rarity ?? 'common'} · +${slot.enhancementLevel ?? 0}`}
                    </div>
                    <div className="button-row">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onWithdraw(idx, moveQty)}
                      >
                        {moveQty !== undefined && slot.kind === 'stack' && slot.quantity > 1
                          ? `Withdraw ${moveQty}`
                          : 'Withdraw'}
                      </button>
                    </div>
                  </>
                ) : (
                  <span className="empty-slot">Empty Box</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
