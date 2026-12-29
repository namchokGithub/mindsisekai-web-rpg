import { useEffect, useRef, useState } from 'react';
import { CONTENT, RULES } from '../../core/content';
import type { CharacterStats } from '../../core/modifiers';
import type { InventoryItem } from '../../core/types';
import { resolveTransferQty, TRANSFER_PRESETS, type TransferPreset } from '../drag';
import { changedStats, StatPreview } from './StatPreview';

export interface BagItemActions {
  onDiscard: (slotIndex: number, quantity: number) => void;
  onEquip?: (slotIndex: number) => void;
  onUseItem?: (slotIndex: number) => void;
  onDeposit?: (slotIndex: number, quantity?: number) => void;
  onEnhanceBag?: (slotIndex: number) => void;
}

interface BagItemDetailProps extends BagItemActions {
  slot: InventoryItem;
  index: number;
  disabled: boolean;
  canEquip: boolean;
  canUseConsumable: boolean;
  transferPreset: TransferPreset;
  onChangeTransferPreset?: (preset: TransferPreset) => void;
  equipPreview?: (slotIndex: number) => { before: CharacterStats; after: CharacterStats } | null;
  /** The item is gone and took the focused button with it. */
  onFocusLost: () => void;
}

/** What the selected bag item is and what can be done with it. Remount per item (key) so a pending discard never carries over. */
export function BagItemDetail({
  slot,
  index,
  disabled,
  canEquip,
  canUseConsumable,
  transferPreset,
  onChangeTransferPreset,
  equipPreview,
  onFocusLost,
  onDiscard,
  onEquip,
  onUseItem,
  onDeposit,
  onEnhanceBag,
}: BagItemDetailProps) {
  const [confirming, setConfirming] = useState(false);
  const [discardQty, setDiscardQty] = useState(1);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    return () => {
      // Still connected means React only re-ran the effect (StrictMode), not a real unmount.
      if (!el?.isConnected && (document.activeElement === null || document.activeElement === document.body)) {
        onFocusLost();
      }
    };
    // Only on unmount.
  }, []);

  const def = CONTENT.items[slot.itemId];
  const stack = slot.kind === 'stack' ? slot : null;
  const maxQty = stack?.quantity ?? 1;
  const usable = stack !== null && def?.kind === 'consumable' && onUseItem !== undefined;
  const preview = slot.kind === 'equipment' ? (equipPreview?.(index) ?? null) : null;
  const storeQty = resolveTransferQty(slot, transferPreset);
  const blocked =
    slot.kind === 'equipment' && !canEquip
      ? 'Stop your activity or fight to equip or enhance.'
      : usable && !canUseConsumable
        ? 'Food and potions work between fights only.'
        : null;

  return (
    <div ref={ref} className="bag-detail" role="group" aria-label="Selected item">
      <div className="bag-detail-head">
        <strong>{def?.name ?? slot.itemId}</strong>
        <span className="num meta">
          {slot.kind === 'stack'
            ? `${slot.quantity} / ${RULES.materialStackLimit}`
            : `${slot.rarity ?? 'common'}${slot.affixId ? ` · ${CONTENT.affixes[slot.affixId]?.name ?? slot.affixId}` : ''} · +${slot.enhancementLevel ?? 0}`}
        </span>
      </div>
      {def?.healAmount !== undefined && <span className="num">Heals {def.healAmount} HP</span>}
      {preview &&
        (changedStats(preview.before, preview.after).length > 0 ? (
          <StatPreview before={preview.before} after={preview.after} />
        ) : (
          <span className="meta">Same stats as what you wear now</span>
        ))}
      {blocked && <span className="reason">{blocked}</span>}

      {confirming ? (
        <div className="button-row">
          {stack && maxQty > 1 && (
            <input
              type="number"
              aria-label="Discard quantity"
              min={1}
              max={maxQty}
              value={Math.min(Math.max(1, discardQty), maxQty)}
              disabled={disabled}
              onChange={(e) => setDiscardQty(Number(e.target.value))}
              style={{ width: '64px' }}
            />
          )}
          <button
            type="button"
            className="btn-danger"
            disabled={disabled}
            onClick={() => {
              onDiscard(index, stack ? Math.min(Math.max(1, Math.floor(discardQty)), maxQty) : 1);
              setConfirming(false);
            }}
          >
            Confirm Discard
          </button>
          <button type="button" autoFocus onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          {onDeposit && onChangeTransferPreset && maxQty > 1 && (
            <div className="split-presets" role="group" aria-label="Amount to store">
              <span className="meta">Amount</span>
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
          <div className="button-row">
            {slot.kind === 'equipment' && onEquip && (
              <button type="button" className="btn-primary" disabled={disabled || !canEquip} onClick={() => onEquip(index)}>
                Equip
              </button>
            )}
            {slot.kind === 'equipment' && onEnhanceBag && (
              <button type="button" disabled={disabled || !canEquip} onClick={() => onEnhanceBag(index)}>
                Enhance
              </button>
            )}
            {usable && (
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
              <button type="button" disabled={disabled} onClick={() => onDeposit(index, storeQty)}>
                {storeQty !== undefined && maxQty > 1 ? `Store ${storeQty}` : 'Store'}
              </button>
            )}
            <button
              type="button"
              className="btn-ghost bag-discard"
              disabled={disabled}
              onClick={() => {
                setDiscardQty(1);
                setConfirming(true);
              }}
            >
              Discard
            </button>
          </div>
        </>
      )}
    </div>
  );
}
