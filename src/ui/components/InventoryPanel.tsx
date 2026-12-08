import { P0_DEFINITIONS } from '../../core/definitions';
import type { InventoryState } from '../../core/types';

interface InventoryPanelProps {
  inventory: InventoryState;
}

export function InventoryPanel({ inventory }: InventoryPanelProps) {
  return (
    <section className="card">
      <h2>Inventory ({P0_DEFINITIONS.inventorySlotCount} Slots)</h2>
      <div className="inventory-grid">
        {inventory.slots.map((slot, index) => (
          <div key={index} className="inventory-slot">
            <span className="meta">Slot {index + 1}</span>
            {slot ? (
              <div>
                <strong>
                  {slot.itemId === P0_DEFINITIONS.oreItemId
                    ? P0_DEFINITIONS.oreItemName
                    : slot.itemId}
                </strong>
                <div>
                  {slot.quantity} / {P0_DEFINITIONS.inventoryStackLimit}
                </div>
              </div>
            ) : (
              <span className="empty-slot">Empty</span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
