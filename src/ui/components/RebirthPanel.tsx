import { useState } from 'react';
import { CONTENT, type OriginId } from '../../core/content';
import { computeLegacyBonus } from '../../core/legacy';
import { previewRebirth } from '../../core/rebirth';
import type { GameState } from '../../core/types';
import { lifeText } from '../labels';
import { PixelIcon } from '../pixel/PixelIcon';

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
  const [selectedOrigin, setSelectedOrigin] = useState<OriginId>(
    preview.origins.includes(state.character.originId)
      ? state.character.originId
      : (preview.origins[0] ?? 'human')
  );
  const [discardPendingConfirmed, setDiscardPendingConfirmed] = useState(false);
  // Life ID we just asked to be reborn into; the summary shows once state reaches it.
  const [rebornInto, setRebornInto] = useState<string | null>(null);
  const showSummary = rebornInto !== null && state.rebirth.lifeId === rebornInto;

  const canConfirm =
    !disabled &&
    preview.eligible &&
    (!preview.hasPendingLoot || discardPendingConfirmed);

  return (
    <section className="card">
      <div className="card-head">
        <h2>
          <PixelIcon name="flame" scale={2} /> Rebirth &amp; Legacy
        </h2>
      </div>
      <div className="row-sub">
        <span className="chip chip-active">{lifeText(preview.currentLifeId)}</span>
        <span className="chip">Rebirths {state.rebirth.count}</span>
        <span className="chip chip-gold">
          Gathering speed +{(preview.legacyBonusBefore * 100).toFixed(1)}%
        </span>
      </div>

      {showSummary && (
        <div role="status" className="banner banner-ok rebirth-summary">
          <div>
            <strong>Rebirth complete — welcome to {lifeText(state.rebirth.lifeId)}.</strong>
            <ul>
              <li>
                Origin: {CONTENT.origins[state.character.originId]?.name ?? state.character.originId} · Lv{' '}
                {state.character.level}
              </li>
              <li>
                Gathering speed legacy: +{(computeLegacyBonus(state.rebirth.count) * 100).toFixed(1)}%
                (Rebirth #{state.rebirth.count})
              </li>
              <li>Bag kept at {state.inventory.slots.length} slots (emptied) · Gold reset to {state.wallet.gold}g</li>
            </ul>
          </div>
          <button type="button" onClick={() => setRebornInto(null)}>
            Dismiss
          </button>
        </div>
      )}

      {!preview.eligible ? (
        <div className="subcard">
          <h3>Not yet eligible</h3>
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
          <h3>Rebirth preview</h3>
          <p className="meta">
            Next: <strong>{lifeText(preview.nextLifeId)}</strong> · Legacy gathering speed:{' '}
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
              <strong>Origin for {lifeText(preview.nextLifeId)}:</strong>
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

          <p className="banner banner-warn">
            Rebirth cannot be undone. Everything under “Reset” is gone for good.
          </p>
          <div className="button-row">
            <button
              type="button"
              className="btn-danger"
              disabled={!canConfirm}
              onClick={() => {
                setRebornInto(preview.nextLifeId);
                onConfirmRebirth({
                  previewRevision: preview.revision,
                  originId: selectedOrigin,
                  confirmDiscardPendingLoot: discardPendingConfirmed,
                });
              }}
            >
              Confirm Rebirth ({lifeText(preview.nextLifeId)})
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
                {lifeText(h.lifeId)} — {CONTENT.origins[h.originId]?.name ?? h.originId} · Lv {h.characterLevel}
                {h.bossCleared ? ' · Boss Cleared' : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
