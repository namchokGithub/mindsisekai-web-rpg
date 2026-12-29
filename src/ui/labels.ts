import { CONTENT, type ModifierDef } from '../core/content';

/** One naming for stats everywhere the player compares builds. */
export const STAT_TEXT: Record<ModifierDef['stat'], string> = {
  maxHp: 'Max HP',
  attack: 'ATK',
  armor: 'ARM',
  miningSpeed: 'Mining speed',
  woodcuttingSpeed: 'Woodcutting speed',
  fishingSpeed: 'Fishing speed',
  productionSpeed: 'Production speed',
};

/** e.g. "ATK +3", "Mining speed +15%". */
export function statChangeText(stat: ModifierDef['stat'], value: number, kind: 'flat' | 'rate'): string {
  const sign = value > 0 ? '+' : '−';
  const size = Math.abs(value);
  return `${STAT_TEXT[stat]} ${sign}${kind === 'rate' ? `${Math.round(size * 100)}%` : size}`;
}

export function modifierText(mod: ModifierDef): string {
  return statChangeText(mod.stat, mod.value, mod.kind === 'flat' ? 'flat' : 'rate');
}

/** Player-facing text for engine reason codes (start blocks, stop reasons, queue blocks). */
const REASON_TEXT: Record<string, string> = {
  busy: 'Another activity is running',
  completed: 'Finished',
  user_stopped: 'Stopped by you',
  inventory_full: 'Bag is full',
  node_depleted: 'Resource depleted — wait for respawn',
  lifecycle_paused: 'Paused while the game was closed',
  missing_inputs: 'Not enough materials',
  pending_loot_unclaimed: 'Claim pending loot first',
  unknown_target: 'Not available',
};

export function reasonText(code: string | null | undefined): string {
  if (!code) return '';
  return REASON_TEXT[code] ?? code.replace(/_/g, ' ');
}

const SKILL_TEXT: Record<string, string> = {
  mining: 'Mining',
  woodcutting: 'Woodcutting',
  fishing: 'Fishing',
  smithing: 'Smithing',
  crafting: 'Crafting',
  cooking: 'Cooking',
  alchemy: 'Alchemy',
  farming: 'Farming',
  combat: 'Combat',
  character: 'Character',
};

export function skillText(track: string): string {
  return SKILL_TEXT[track] ?? track.charAt(0).toUpperCase() + track.slice(1);
}

/** Human name for an activity target (gather node, recipe, harvest plot). */
export function targetText(kind: string | null, targetId: string | null): string {
  if (!targetId) return '';
  const plot = /^plot-([0-9]+)$/.exec(targetId);
  if (kind === 'harvest' || plot) return plot ? `Harvest Plot ${Number(plot[1]) + 1}` : 'Harvest';
  const node = (CONTENT.nodes as Record<string, { name: string } | undefined>)[targetId];
  if (node) return node.name;
  const recipe = (CONTENT.recipes as Record<string, { name: string } | undefined>)[targetId];
  if (recipe) return recipe.name;
  return targetId.replace(/_/g, ' ');
}

export function itemText(itemId: string): string {
  return (CONTENT.items as Record<string, { name: string } | undefined>)[itemId]?.name ?? itemId;
}

export function seconds(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped === 0) return '0s';
  if (clamped < 1000) {
    const tenths = Math.max(0.1, Math.round(clamped / 100) / 10);
    return tenths >= 1 ? '1s' : `${tenths.toFixed(1)}s`;
  }
  const totalSec = Math.ceil(clamped / 1000);
  if (totalSec < 60) {
    return `${totalSec}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  return remSec === 0 ? `${mins}m` : `${mins}m ${remSec}s`;
}

/**
 * Live timer text with tenths under 10s ('2.3s'); falls back to whole seconds above that.
 * 'elapsed' rounds down (time done so far), 'remaining' rounds up (never shows 0 early).
 */
export function liveSeconds(ms: number, mode: 'elapsed' | 'remaining' = 'remaining'): string {
  const clamped = Math.max(0, ms);
  const round = mode === 'elapsed' ? Math.floor : Math.ceil;
  if (clamped < 10_000) {
    return `${(round(clamped / 100) / 10).toFixed(1)}s`;
  }
  return seconds(round(clamped / 1000) * 1000);
}

/** 'life-3' → 'Life 3' */
export function lifeText(lifeId: string): string {
  const match = /^life-(\d+)$/.exec(lifeId);
  return match ? `Life ${match[1]}` : lifeId;
}

function replaceKnownIds(text: string): string {
  let out = text;
  for (const [id, item] of Object.entries(CONTENT.items)) {
    if (out.includes(id)) {
      out = out.split(id).join(item.name);
    }
  }
  return out;
}

function capitalizeSentence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const first = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(first) ? first : `${first}.`;
}

/** Converts raw engine rejection strings ("missing_inputs: insufficient iron_ingot") into clean player messages. */
export function formatAlertMessage(raw: string | null | undefined): string {
  if (!raw) return '';
  const match = /^([a-z_]+):\s*(.*)$/i.exec(raw.trim());
  if (!match) {
    return capitalizeSentence(replaceKnownIds(raw));
  }
  const code = match[1]!.toLowerCase();
  const detail = replaceKnownIds(match[2] ?? '').trim();

  switch (code) {
    case 'inventory_full':
      return 'Your bag is full — free a slot or store items at Home.';
    case 'busy':
      return 'Finish or stop your current activity first.';
    case 'pending_loot_unclaimed':
      return 'Claim or discard pending loot before continuing.';
    case 'node_depleted':
      return 'Resource depleted — wait for it to respawn.';
    case 'missing_inputs': {
      const insuff = /^insufficient\s+(.+)$/i.exec(detail);
      if (insuff) return `Not enough ${insuff[1]} in your bag.`;
      return detail ? capitalizeSentence(detail) : 'Not enough materials in your bag.';
    }
    case 'invalid_slot':
      return 'That slot is empty or unavailable.';
    case 'duplicate_action':
      return 'That action was already completed.';
    case 'unknown_target':
      return 'That action is not available right now.';
    case 'requirement_not_met': {
      const gold = /^insufficient gold\s*\(need (\d+), have (\d+)\)$/i.exec(detail);
      if (gold) return `Not enough gold (need ${gold[1]}g, have ${gold[2]}g).`;
      return detail ? capitalizeSentence(detail) : 'Requirements not met.';
    }
    default:
      return detail ? capitalizeSentence(detail) : reasonText(code);
  }
}
