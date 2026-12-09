import { ICONS, type IconName } from './icons';

const has = (name: string): name is IconName => Object.prototype.hasOwnProperty.call(ICONS, name);

const NODE_ICON: Record<string, IconName> = {
  starter_ore_vein: 'ore_vein',
  starter_oak_tree: 'oak_tree',
  starter_pond: 'pond',
};

const SKILL_ICON: Record<string, IconName> = {
  character: 'star',
  mining: 'iron_pickaxe',
  woodcutting: 'iron_axe',
  fishing: 'raw_fish',
  farming: 'wheat',
  smithing: 'iron_ingot',
  crafting: 'hammer',
  cooking: 'grilled_fish',
  alchemy: 'healing_potion',
  combat: 'iron_sword',
};

const AREA_ICON: Record<string, IconName> = {
  starting_home: 'house',
  whispering_forest: 'oak_tree',
  iron_cavern: 'ore_vein',
  ancient_ruins: 'ancient_guardian',
};

const COMBAT_SKILL_ICON: Record<string, IconName> = {
  basic_attack: 'iron_sword',
  slash: 'iron_sword',
  guard: 'shield',
};

export const NAV_ICON: Record<string, IconName> = {
  overview: 'flag',
  skills: 'star',
  home: 'house',
  world: 'globe',
  merchant: 'coin_bag',
  journal: 'book',
  rebirth: 'flame',
  settings: 'gear',
};

/** Item and enemy IDs share names with their icons. */
export function itemIcon(itemId: string): IconName | null {
  return has(itemId) ? itemId : null;
}

export function enemyIcon(enemyId: string): IconName | null {
  return has(enemyId) ? enemyId : null;
}

export function nodeIcon(nodeId: string): IconName | null {
  return NODE_ICON[nodeId] ?? null;
}

export function skillIcon(track: string): IconName | null {
  return SKILL_ICON[track] ?? null;
}

export function areaIcon(areaId: string): IconName | null {
  return AREA_ICON[areaId] ?? null;
}

export function combatSkillIcon(skillId: string): IconName | null {
  return COMBAT_SKILL_ICON[skillId] ?? null;
}

/** Recipes show the icon of their first output item. */
export function recipeIcon(outputItemId: string | undefined): IconName | null {
  return outputItemId ? itemIcon(outputItemId) : null;
}
