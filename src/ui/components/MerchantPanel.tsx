import { useState } from 'react';
import { CONTENT, RULES, type ItemId } from '../../core/content';
import type { GameState } from '../../core/types';
import { itemIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface MerchantPanelProps {
  state: GameState;
  disabled?: boolean;
  onBuy: (itemId: ItemId, quantity: number) => void;
  onSell: (slotIndex: number, quantity: number) => void;
}

export function MerchantPanel({ state, disabled = false, onBuy, onSell }: MerchantPanelProps) {
  const [customQtys, setCustomQtys] = useState<Record<number, number>>({});
  const buyEntries = Object.entries(CONTENT.merchantBuyPrices) as Array<[ItemId, number]>;
  const gold = state.wallet.gold;

  return (
    <section className="card">
      <div className="card-head">
        <h2>Merchant</h2>
        <span className="chip chip-gold">
          <PixelIcon name="coin" scale={1} />
          {gold} gold
        </span>
      </div>

      <h3 style={{ marginTop: 'var(--space-3)' }}>Buy</h3>
      <div className="list">
        {buyEntries.map(([itemId, price]) => {
          const itemDef = CONTENT.items[itemId];
          const icon = itemIcon(itemId);
          return (
            <div key={itemId} className="row has-icon">
              {icon ? <PixelIcon name={icon} scale={2} /> : <span />}
              <div>
                <div className="row-title">{itemDef.name}</div>
                <div className="row-sub">
                  <span className={`chip ${gold >= price ? 'chip-gold' : 'chip-missing'}`}>{price} gold</span>
                </div>
              </div>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={disabled || gold < price}
                  onClick={() => onBuy(itemId, 1)}
                >
                  Buy 1
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <h3 style={{ marginTop: 'var(--space-4)' }}>Sell from your bag</h3>
      {state.inventory.slots.every((s) => s === null) ? (
        <p className="meta">Your bag is empty.</p>
      ) : (
        <div className="list">
          {state.inventory.slots.map((slot, idx) => {
            if (!slot) return null;
            const itemDef = CONTENT.items[slot.itemId];
            const sellPrice = CONTENT.merchantSellPrices[slot.itemId];
            const icon = itemIcon(slot.itemId);
            return (
              <div key={idx} className="row has-icon">
                {icon ? <PixelIcon name={icon} scale={2} /> : <span />}
                <div>
                  <div className="row-title">{itemDef.name}</div>
                  <div className="row-sub">
                    {slot.kind === 'stack' && (
                      <span className="num">
                        ×{slot.quantity} of {RULES.materialStackLimit}
                      </span>
                    )}
                    <span className="chip chip-gold">{sellPrice} gold each</span>
                  </div>
                </div>
                <div className="row-actions" style={{ flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-sm"
                    disabled={disabled}
                    onClick={() => onSell(idx, 1)}
                  >
                    Sell 1 (+{sellPrice}g)
                  </button>
                  {slot.kind === 'stack' && slot.quantity > 1 && (() => {
                    const maxQty = slot.quantity;
                    const chosen = Math.min(Math.max(1, Math.floor(customQtys[idx] ?? 1)), maxQty);
                    return (
                      <>
                        <input
                          type="number"
                          aria-label={`Sell quantity for ${itemDef.name} in slot ${idx + 1}`}
                          min={1}
                          max={maxQty}
                          value={chosen}
                          disabled={disabled}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setCustomQtys((prev) => ({
                              ...prev,
                              [idx]: Number.isFinite(val) ? val : 1,
                            }));
                          }}
                          style={{ width: '64px', padding: '4px 6px' }}
                        />
                        <button
                          type="button"
                          className="btn-sm"
                          disabled={disabled}
                          onClick={() => onSell(idx, chosen)}
                        >
                          Sell {chosen} (+{chosen * sellPrice}g)
                        </button>
                        <button
                          type="button"
                          className="btn-sm btn-primary"
                          disabled={disabled}
                          onClick={() => onSell(idx, maxQty)}
                        >
                          Sell All (+{maxQty * sellPrice}g)
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
