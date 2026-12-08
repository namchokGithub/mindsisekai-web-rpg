import { useState } from 'react';
import { CONTENT, type OriginId } from '../../core/content';
import { previewRebirth } from '../../core/rebirth';
import type { GameState } from '../../core/types';

interface RebirthPanelProps {
  state: GameState;
  disabled?: boolean;
  onConfirmRebirth: (params: {
    previewRevision: number;
    originId: OriginId;
    confirmDiscardPendingLoot: boolean;
  }) => void;
}

export function RebirthPanel({
  state,
  disabled = false,
  onConfirmRebirth,
}: RebirthPanelProps) {
  const preview = previewRebirth(state);
  const [selectedOrigin, setSelectedOrigin] = useState<OriginId>(state.character.originId);
  const [discardPendingConfirmed, setDiscardPendingConfirmed] = useState(false);

  const canConfirm =
    !disabled &&
    preview.eligible &&
    (!preview.hasPendingLoot || discardPendingConfirmed);

  return (
    <section className="card">
      <h2>Rebirth &amp; Legacy</h2>
      <p className="meta">
        Current Life: <strong>{preview.currentLifeId}</strong> · Rebirth Count:{' '}
        <strong>{state.rebirth.count}</strong> · Gathering Speed Legacy:{' '}
        <strong>+{(preview.legacyBonusBefore * 100).toFixed(1)}%</strong>
      </p>

      {!preview.eligible ? (
        <div className="subcard">
          <h3>Not Yet Eligible</h3>
          <ul>
            {preview.reasons.map((r, i) => (
              <li key={i} className="meta">
                {r}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="subcard">
          <h3>Rebirth Preview (Rev #{preview.revision})</h3>
          <p className="meta">
            Next Life: <strong>{preview.nextLifeId}</strong> · Legacy Gathering Speed:{' '}
            <strong>
              +{(preview.legacyBonusBefore * 100).toFixed(1)}% → +
              {(preview.legacyBonusAfter * 100).toFixed(1)}%
            </strong>
          </p>

          <div style={{ marginTop: 8 }}>
            <strong>Keep (Lifetime):</strong>
            <ul>
              {preview.keep.map((item, i) => (
                <li key={i} className="meta">
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div style={{ marginTop: 8 }}>
            <strong>Reset (Per-Life):</strong>
            <ul>
              {preview.lose.map((item, i) => (
                <li key={i} className="meta">
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div style={{ marginTop: 8 }}>
            <label htmlFor="rebirth-origin-select">
              <strong>Origin for {preview.nextLifeId}:</strong>
            </label>{' '}
            <select
              id="rebirth-origin-select"
              value={selectedOrigin}
              disabled={disabled}
              onChange={(e) => setSelectedOrigin(e.target.value as OriginId)}
            >
              {preview.origins.map((id) => (
                <option key={id} value={id}>
                  {CONTENT.origins[id].name}
                </option>
              ))}
            </select>
          </div>

          {preview.hasPendingLoot && (
            <label className="meta" style={{ display: 'block', marginTop: 8 }}>
              <input
                type="checkbox"
                checked={discardPendingConfirmed}
                disabled={disabled}
                onChange={(e) => setDiscardPendingConfirmed(e.target.checked)}
              />{' '}
              I confirm discarding unclaimed Pending Loot on Rebirth
            </label>
          )}

          <div className="button-row">
            <button
              type="button"
              className="btn-primary"
              disabled={!canConfirm}
              onClick={() =>
                onConfirmRebirth({
                  previewRevision: preview.revision,
                  originId: selectedOrigin,
                  confirmDiscardPendingLoot: discardPendingConfirmed,
                })
              }
            >
              Confirm Rebirth ({preview.nextLifeId})
            </button>
          </div>
        </div>
      )}

      {state.rebirth.history.length > 0 && (
        <div className="subcard">
          <h3>Past Lives</h3>
          <ul>
            {state.rebirth.history.map((h) => (
              <li key={h.lifeId} className="meta">
                {h.lifeId} — {CONTENT.origins[h.originId]?.name ?? h.originId} · Lv {h.characterLevel}
                {h.bossCleared ? ' · Boss Cleared' : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
