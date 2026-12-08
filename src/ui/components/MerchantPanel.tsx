import { CONTENT, type ItemId } from '../../core/content';
import type { GameState } from '../../core/types';

interface MerchantPanelProps {
  state: GameState;
  disabled?: boolean;
  onBuy: (itemId: ItemId, quantity: number) => void;
  onSell: (slotIndex: number, quantity: number) => void;
}

export function MerchantPanel({
  state,
  disabled = false,
  onBuy,
  onSell,
}: MerchantPanelProps) {
  const buyEntries = Object.entries(CONTENT.merchantBuyPrices) as Array<[ItemId, number]>;

  return (
    <section className="card">
      <div className="row-between">
        <h2>Merchant</h2>
        <strong>Gold: {state.wallet.gold}g</strong>
      </div>

      <div className="subcard">
        <h3>Buy</h3>
        {buyEntries.map(([itemId, price]) => {
          const itemDef = CONTENT.items[itemId];
          return (
            <div key={itemId} className="row-between" style={{ marginTop: 6 }}>
              <span>
                <strong>{itemDef.name}</strong> — {price}g
              </span>
              <button
                type="button"
                className="btn-primary"
                disabled={disabled || state.wallet.gold < price}
                onClick={() => onBuy(itemId, 1)}
              >
                Buy 1
              </button>
            </div>
          );
        })}
      </div>

      <div className="subcard">
        <h3>Sell (From Bag Only)</h3>
        {state.inventory.slots.every((s) => s === null) ? (
          <p className="meta">Your bag is empty.</p>
        ) : (
          state.inventory.slots.map((slot, idx) => {
            if (!slot) return null;
            const itemDef = CONTENT.items[slot.itemId];
            const sellPrice = CONTENT.merchantSellPrices[slot.itemId];
            const qty = slot.kind === 'stack' ? slot.quantity : 1;
            return (
              <div key={idx} className="row-between" style={{ marginTop: 6 }}>
                <span>
                  Slot {idx + 1}: <strong>{itemDef.name}</strong>
                  {slot.kind === 'stack' ? ` x${qty}` : ''} ({sellPrice}g each)
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSell(idx, 1)}
                >
                  Sell 1 (+{sellPrice}g)
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
