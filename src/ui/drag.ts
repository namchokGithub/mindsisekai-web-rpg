import type { InventoryItem } from '../core/types';

export const BAG_DRAG_MIME = 'application/x-mindsisekai-bag';
export const STORAGE_DRAG_MIME = 'application/x-mindsisekai-storage';

export type TransferPreset = 1 | 3 | 5 | 10 | 'max';
export const TRANSFER_PRESETS: readonly TransferPreset[] = [1, 3, 5, 10, 'max'];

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
