import type { CharacterStats } from '../../core/modifiers';
import { STAT_TEXT } from '../labels';

const STAT_KINDS = [
  ['maxHp', 'flat'],
  ['attack', 'flat'],
  ['armor', 'flat'],
  ['miningSpeed', 'rate'],
  ['woodcuttingSpeed', 'rate'],
  ['fishingSpeed', 'rate'],
  ['productionSpeed', 'rate'],
] as const;

type StatEntry = (typeof STAT_KINDS)[number];

export function changedStats(before: CharacterStats, after: CharacterStats): StatEntry[] {
  return STAT_KINDS.filter(([key]) => Math.abs(after[key] - before[key]) >= 1e-9);
}

/** Every stat that changes, as "ATK 14 → 17". The numbers come from the core stat engine. */
export function StatPreview({ before, after }: { before: CharacterStats; after: CharacterStats }) {
  const show = (stats: CharacterStats, [key, kind]: StatEntry) =>
    kind === 'rate' ? `×${stats[key].toFixed(2)}` : String(stats[key]);
  return (
    <span className="stat-preview num">
      {changedStats(before, after).map((entry) => (
        <span key={entry[0]}>
          {STAT_TEXT[entry[0]]} {show(before, entry)} → <strong>{show(after, entry)}</strong>
        </span>
      ))}
    </span>
  );
}
