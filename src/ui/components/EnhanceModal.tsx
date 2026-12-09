import { useEffect } from 'react';
import { CONTENT, RULES } from '../../core/content';
import { previewEnhancement, type EnhanceTarget } from '../../core/enhancement';
import { countItem } from '../../core/inventory';
import type { EquipmentInstance, GameState } from '../../core/types';
import { reasonText } from '../labels';
import { itemIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface EnhanceModalProps {
  state: GameState;
  target: EnhanceTarget;
  disabled?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

function resolveInstance(state: GameState, target: EnhanceTarget): EquipmentInstance | null {
  if (target.location === 'equipped') {
    return state.equipment[target.equipSlot] ?? null;
  }
  const slot = state.inventory.slots[target.slotIndex];
  return slot && slot.kind === 'equipment' ? slot : null;
}

function bonusLabel(equipSlot: string | undefined): string {
  if (equipSlot === 'weapon') return '+2 ATK per level';
  if (equipSlot === 'pickaxe') return '+10% Mining Speed per level';
  if (equipSlot === 'axe') return '+10% Woodcutting Speed per level';
  return 'Stats increased';
}

export function EnhanceModal({
  state,
  target,
  disabled = false,
  onConfirm,
  onClose,
}: EnhanceModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const inst = resolveInstance(state, target);
  if (!inst) return null;

  const def = CONTENT.items[inst.itemId];
  const preview = previewEnhancement(state, target);
  const costDef = CONTENT.items[preview.costItemId];
  const haveCost = countItem(state.inventory, preview.costItemId);
  const iconName = itemIcon(inst.itemId);
  const costIcon = itemIcon(preview.costItemId);
  const isMax = preview.currentLevel >= RULES.enhancementMaxLevel;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="card modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="enhance-modal-title"
      >
        <div className="card-head">
          <h2 id="enhance-modal-title">Confirm Enhancement</h2>
          <button
            type="button"
            className="btn-sm btn-ghost"
            aria-label="Close Enhance dialog"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <div className="row has-icon" style={{ marginBottom: 'var(--space-3)' }}>
          {iconName && <PixelIcon name={iconName} scale={3} />}
          <div>
            <div className="row-title">{def?.name ?? inst.itemId}</div>
            <div className="row-sub">
              <span className="chip">{inst.rarity ?? 'common'}</span>
              {inst.affixId && <span className="chip">{inst.affixId.replace(/_/g, ' ')}</span>}
              <span className="chip chip-active">
                {isMax
                  ? `Max (+${preview.currentLevel})`
                  : `+${preview.currentLevel} → +${preview.nextLevel}`}
              </span>
            </div>
          </div>
        </div>

        <div className="subcard">
          <div className="row-between">
            <span className="meta">Effect</span>
            <strong>{bonusLabel(def?.equipSlot)}</strong>
          </div>
          <div className="row-between" style={{ marginTop: 6 }}>
            <span className="meta">Success Rate</span>
            <strong className="num">{Math.round(preview.successChance * 100)}% (Guaranteed)</strong>
          </div>
        </div>

        {!isMax && (
          <div className="subcard">
            <div className="row-between">
              <span className="enhance-cost-item">
                {costIcon && <PixelIcon name={costIcon} scale={1} />}
                <span>{costDef?.name ?? preview.costItemId}</span>
              </span>
              <span className={`chip num ${haveCost >= preview.costQty ? 'chip-ok' : 'chip-missing'}`}>
                {haveCost} / {preview.costQty} in bag
              </span>
            </div>
          </div>
        )}

        {!preview.eligible && preview.reason && (
          <p className="reason" style={{ marginTop: 'var(--space-2)' }}>
            {preview.reason === 'max_level'
              ? `Already at max enhancement level (+${RULES.enhancementMaxLevel}).`
              : preview.reason === 'missing_inputs'
                ? `Need ${preview.costQty} ${costDef?.name ?? preview.costItemId} in your bag.`
                : reasonText(preview.reason)}
          </p>
        )}

        <div className="button-row" style={{ marginTop: 'var(--space-4)', justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={disabled || !preview.eligible}
            onClick={onConfirm}
          >
            Confirm Enhance
          </button>
        </div>
      </section>
    </div>
  );
}
