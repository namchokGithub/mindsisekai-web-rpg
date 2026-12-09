import { CONTENT } from '../core/content';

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
  return `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
}

/** 'life-3' → 'Life 3' */
export function lifeText(lifeId: string): string {
  const match = /^life-(\d+)$/.exec(lifeId);
  return match ? `Life ${match[1]}` : lifeId;
}
