import { CONTENT } from '../core/content';
import type { InventoryItem } from '../core/types';

export const BAG_DRAG_MIME = 'application/x-mindsisekai-bag';
export const STORAGE_DRAG_MIME = 'application/x-mindsisekai-storage';

export type TransferPreset = 1 | 3 | 5 | 10 | 'max';
export const TRANSFER_PRESETS: readonly TransferPreset[] = [1, 3, 5, 10, 'max'];

export type InventorySortKey = 'slot' | 'name' | 'amount' | 'type';

const KIND_ORDER: Record<string, number> = {
  equipment: 0,
  consumable: 1,
  material: 2,
};

export function sortIndexedSlots(
  slots: readonly (InventoryItem | null)[],
  sortBy: InventorySortKey
): Array<{ slot: InventoryItem | null; index: number }> {
  const indexed = slots.map((slot, index) => ({ slot, index }));
  if (sortBy === 'slot') {
    return indexed;
  }

  return indexed.sort((a, b) => {
    if (a.slot === null && b.slot === null) return a.index - b.index;
    if (a.slot === null) return 1;
    if (b.slot === null) return -1;

    const defA = CONTENT.items[a.slot.itemId];
    const defB = CONTENT.items[b.slot.itemId];
    const nameA = defA?.name ?? a.slot.itemId;
    const nameB = defB?.name ?? b.slot.itemId;

    if (sortBy === 'name') {
      return nameA.localeCompare(nameB) || a.index - b.index;
    }
    if (sortBy === 'amount') {
      const qtyA = a.slot.kind === 'stack' ? a.slot.quantity : 1;
      const qtyB = b.slot.kind === 'stack' ? b.slot.quantity : 1;
      return qtyB - qtyA || nameA.localeCompare(nameB) || a.index - b.index;
    }
    // sortBy === 'type'
    const kindA = KIND_ORDER[defA?.kind ?? ''] ?? 99;
    const kindB = KIND_ORDER[defB?.kind ?? ''] ?? 99;
    return kindA - kindB || nameA.localeCompare(nameB) || a.index - b.index;
  });
}

export function resolveTransferQty(
  slot: InventoryItem | null | undefined,
  preset: TransferPreset
): number | undefined {
  if (!slot || slot.kind !== 'stack' || preset === 'max') {
    return undefined;
  }
  return Math.min(preset, slot.quantity);
}

export function startSlotDrag(
  dataTransfer: DataTransfer,
  mime: typeof BAG_DRAG_MIME | typeof STORAGE_DRAG_MIME,
  slotIndex: number
): void {
  dataTransfer.setData(mime, String(slotIndex));
  dataTransfer.effectAllowed = 'move';
}

export function canAcceptDrag(
  dataTransfer: DataTransfer,
  expectedMime: typeof BAG_DRAG_MIME | typeof STORAGE_DRAG_MIME
): boolean {
  return Array.from(dataTransfer.types).includes(expectedMime);
}

export function readDroppedSlotIndex(
  dataTransfer: DataTransfer,
  expectedMime: typeof BAG_DRAG_MIME | typeof STORAGE_DRAG_MIME
): number | null {
  const raw = dataTransfer.getData(expectedMime);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}
