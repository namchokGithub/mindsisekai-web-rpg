import { useState } from 'react';
import { CONTENT } from '../../core/content';
import type { PendingLootBundle } from '../../core/types';

interface PendingLootPanelProps {
  bundle: PendingLootBundle | null;
  disabled?: boolean;
  onClaimAll: () => void;
  onClaimItem: (entryId: string) => void;
  onDiscardAll: () => void;
}

export function PendingLootPanel({
  bundle,
  disabled = false,
  onClaimAll,
  onClaimItem,
  onDiscardAll,
}: PendingLootPanelProps) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  if (!bundle || bundle.entries.length === 0) {
    return null;
  }

  return (
    <section className="card banner-warn">
      <h2>Pending Loot (Unclaimed)</h2>
      <p className="meta">Claim or discard pending loot before starting new activities.</p>
      {bundle.entries.map((entry) => (
        <div key={entry.entryId} className="row-between subcard">
          <span>
            {CONTENT.items[entry.itemId]?.name ?? entry.itemId} × {entry.quantity}
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onClaimItem(entry.entryId)}
          >
            Claim Item
          </button>
        </div>
      ))}
      <div className="button-row">
        <button type="button" className="btn-primary" disabled={disabled} onClick={onClaimAll}>
          Claim All
        </button>
        {confirmDiscard ? (
          <>
            <button
              type="button"
              className="btn-danger"
              disabled={disabled}
              onClick={() => {
                onDiscardAll();
                setConfirmDiscard(false);
              }}
            >
              Confirm Discard Loot
            </button>
            <button type="button" onClick={() => setConfirmDiscard(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn-danger"
            disabled={disabled}
            onClick={() => setConfirmDiscard(true)}
          >
            Discard Pending Loot
          </button>
        )}
      </div>
    </section>
  );
}
