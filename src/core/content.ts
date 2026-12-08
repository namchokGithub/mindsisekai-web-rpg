export type ItemId =
  | 'iron_ore'
  | 'oak_wood'
  | 'iron_ingot'
  | 'slime_gel'
  | 'iron_pickaxe'
  | 'iron_axe'
  | 'iron_sword';

export type NodeId = 'starter_ore_vein' | 'starter_oak_tree';

export type RecipeId =
  | 'smelt_iron_ingot'
  | 'craft_iron_pickaxe'
  | 'craft_iron_axe'
  | 'craft_iron_sword';

export type EnemyId = 'green_slime' | 'cave_beetle';

export type CombatSkillId = 'basic_attack' | 'slash' | 'guard';

export type EquipSlot = 'weapon' | 'pickaxe' | 'axe';

export type SkillTrack = 'mining' | 'woodcutting' | 'smithing' | 'crafting' | 'combat';

export type ModifierStat = 'attack' | 'armor' | 'maxHp' | 'miningSpeed' | 'woodcuttingSpeed';

export interface ModifierDef {
  readonly stat: ModifierStat;
  readonly kind: 'flat' | 'additiveRate';
  readonly value: number;
}

export interface ItemQty {
  readonly itemId: ItemId;
  readonly quantity: number;
}

export interface ItemDef {
  readonly id: ItemId;
  readonly name: string;
  readonly kind: 'material' | 'equipment';
  readonly equipSlot?: EquipSlot;
  readonly modifiers?: readonly ModifierDef[];
}

export interface NodeDef {
  readonly id: NodeId;
  readonly name: string;
  readonly skill: 'mining' | 'woodcutting';
  readonly speedStat: ModifierStat;
  readonly baseDurationMs: number;
  readonly output: ItemQty;
  readonly characterExp: number;
  readonly skillExp: number;
  readonly maxCharges: number;
  readonly respawnMs: number;
}

export interface RecipeDef {
  readonly id: RecipeId;
  readonly name: string;
  readonly skill: 'smithing' | 'crafting';
  readonly inputs: readonly ItemQty[];
  readonly output: ItemQty;
  readonly baseDurationMs: number;
  readonly characterExp: number;
  readonly skillExp: number;
}

export interface RewardTable {
  readonly guaranteed: readonly ItemQty[];
  readonly independent: readonly (ItemQty & { readonly chance: number })[];
  readonly weighted: readonly {
    readonly draws: number;
    readonly entries: readonly (ItemQty & { readonly weight: number })[];
  }[];
}

export interface EnemyDef {
  readonly id: EnemyId;
  readonly name: string;
  readonly maxHp: number;
  readonly attack: number;
  readonly armor: number;
  readonly attackIntervalMs: number;
  readonly special: {
    readonly id: 'shell_bash';
    readonly coefficient: number;
    readonly cooldownMs: number;
  } | null;
  readonly rewards: RewardTable;
  readonly characterExp: number;
  readonly combatExp: number;
}

export interface CombatSkillDef {
  readonly id: CombatSkillId;
  readonly name: string;
  readonly durationMs: number;
  readonly cooldownMs: number;
  readonly coefficient: number;
  readonly appliesGuarded: boolean;
}

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object') {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        deepFreeze(value);
      }
    }
  }
  return obj;
}

export const RULES = deepFreeze({
  schemaVersion: 3 as const,
  originId: 'wanderer',
  originName: 'Wanderer (Fixed Origin)',
  inventorySlotCount: 8,
  materialStackLimit: 20,
  minActionDurationMs: 500,
  armorK: 20,
  armorReductionCap: 0.75,
  minDamage: 1,
  guardedIncomingMultiplier: 0.6,
  guardedDurationMs: 4000,
  pendingLootMaxEntries: 4,
  pendingLootMaxBundles: 1,
  defeatRecoverRatio: 0.5,
  nodeChargeCost: 1,
  levelCap: 10,
  offlineCapMs: 8 * 60 * 60 * 1000,
  checkpointCadenceMs: 1000,
  queueMaxEntries: 5,
  autoCombatGuardHpRatio: 0.4,
  defaultAutoCombatStopHpRatio: 0.25,
});

export const CONTENT = deepFreeze({
  items: {
    iron_ore: { id: 'iron_ore', name: 'Iron Ore', kind: 'material' },
    oak_wood: { id: 'oak_wood', name: 'Oak Wood', kind: 'material' },
    iron_ingot: { id: 'iron_ingot', name: 'Iron Ingot', kind: 'material' },
    slime_gel: { id: 'slime_gel', name: 'Slime Gel', kind: 'material' },
    iron_pickaxe: {
      id: 'iron_pickaxe',
      name: 'Iron Pickaxe',
      kind: 'equipment',
      equipSlot: 'pickaxe',
      modifiers: [{ stat: 'miningSpeed', kind: 'additiveRate', value: 0.25 }],
    },
    iron_axe: {
      id: 'iron_axe',
      name: 'Iron Axe',
      kind: 'equipment',
      equipSlot: 'axe',
      modifiers: [{ stat: 'woodcuttingSpeed', kind: 'additiveRate', value: 0.25 }],
    },
    iron_sword: {
      id: 'iron_sword',
      name: 'Iron Sword',
      kind: 'equipment',
      equipSlot: 'weapon',
      modifiers: [{ stat: 'attack', kind: 'flat', value: 6 }],
    },
  } as Record<ItemId, ItemDef>,

  nodes: {
    starter_ore_vein: {
      id: 'starter_ore_vein',
      name: 'Starter Ore Vein',
      skill: 'mining',
      speedStat: 'miningSpeed',
      baseDurationMs: 5000,
      output: { itemId: 'iron_ore', quantity: 1 },
      characterExp: 10,
      skillExp: 5,
      maxCharges: 2,
      respawnMs: 10000,
    },
    starter_oak_tree: {
      id: 'starter_oak_tree',
      name: 'Starter Oak Tree',
      skill: 'woodcutting',
      speedStat: 'woodcuttingSpeed',
      baseDurationMs: 4000,
      output: { itemId: 'oak_wood', quantity: 1 },
      characterExp: 10,
      skillExp: 5,
      maxCharges: 3,
      respawnMs: 10000,
    },
  } satisfies Record<NodeId, NodeDef>,

  recipes: {
    smelt_iron_ingot: {
      id: 'smelt_iron_ingot',
      name: 'Smelt Iron Ingot',
      skill: 'smithing',
      inputs: [{ itemId: 'iron_ore', quantity: 2 }],
      output: { itemId: 'iron_ingot', quantity: 1 },
      baseDurationMs: 3000,
      characterExp: 8,
      skillExp: 6,
    },
    craft_iron_pickaxe: {
      id: 'craft_iron_pickaxe',
      name: 'Craft Iron Pickaxe',
      skill: 'smithing',
      inputs: [
        { itemId: 'iron_ingot', quantity: 2 },
        { itemId: 'oak_wood', quantity: 1 },
      ],
      output: { itemId: 'iron_pickaxe', quantity: 1 },
      baseDurationMs: 4000,
      characterExp: 12,
      skillExp: 10,
    },
    craft_iron_axe: {
      id: 'craft_iron_axe',
      name: 'Craft Iron Axe',
      skill: 'smithing',
      inputs: [
        { itemId: 'iron_ingot', quantity: 2 },
        { itemId: 'oak_wood', quantity: 1 },
      ],
      output: { itemId: 'iron_axe', quantity: 1 },
      baseDurationMs: 4000,
      characterExp: 12,
      skillExp: 10,
    },
    craft_iron_sword: {
      id: 'craft_iron_sword',
      name: 'Craft Iron Sword',
      skill: 'crafting',
      inputs: [
        { itemId: 'iron_ingot', quantity: 2 },
        { itemId: 'oak_wood', quantity: 1 },
      ],
      output: { itemId: 'iron_sword', quantity: 1 },
      baseDurationMs: 4000,
      characterExp: 12,
      skillExp: 10,
    },
  } satisfies Record<RecipeId, RecipeDef>,

  enemies: {
    green_slime: {
      id: 'green_slime',
      name: 'Green Slime',
      maxHp: 30,
      attack: 6,
      armor: 2,
      attackIntervalMs: 2200,
      special: null,
      rewards: {
        guaranteed: [{ itemId: 'slime_gel', quantity: 1 }],
        independent: [{ itemId: 'iron_ore', quantity: 1, chance: 0.35 }],
        weighted: [],
      },
      characterExp: 20,
      combatExp: 10,
    },
    cave_beetle: {
      id: 'cave_beetle',
      name: 'Cave Beetle',
      maxHp: 65,
      attack: 11,
      armor: 6,
      attackIntervalMs: 2000,
      special: { id: 'shell_bash', coefficient: 1.4, cooldownMs: 6000 },
      rewards: {
        guaranteed: [{ itemId: 'iron_ore', quantity: 2 }],
        independent: [],
        weighted: [
          {
            draws: 1,
            entries: [
              { itemId: 'slime_gel', quantity: 1, weight: 70 },
              { itemId: 'iron_ingot', quantity: 1, weight: 30 },
            ],
          },
        ],
      },
      characterExp: 40,
      combatExp: 20,
    },
  } satisfies Record<EnemyId, EnemyDef>,

  combatSkills: {
    basic_attack: {
      id: 'basic_attack',
      name: 'Basic Attack',
      durationMs: 1500,
      cooldownMs: 0,
      coefficient: 1.0,
      appliesGuarded: false,
    },
    slash: {
      id: 'slash',
      name: 'Slash',
      durationMs: 1800,
      cooldownMs: 5000,
      coefficient: 1.6,
      appliesGuarded: false,
    },
    guard: {
      id: 'guard',
      name: 'Guard',
      durationMs: 800,
      cooldownMs: 6000,
      coefficient: 0,
      appliesGuarded: true,
    },
  } satisfies Record<CombatSkillId, CombatSkillDef>,
});

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

export function validateContent(content: typeof CONTENT): string[] {
  const errors: string[] = [];
  const itemIds = new Set<string>(Object.keys(content.items));

  for (const [key, item] of Object.entries(content.items) as Array<[string, ItemDef]>) {
    if (key !== item.id) {
      errors.push(`Item key "${key}" does not match id "${item.id}"`);
    }
    if (item.kind === 'equipment' && !item.equipSlot) {
      errors.push(`Equipment item "${item.id}" missing equipSlot`);
    }
  }

  for (const [key, node] of Object.entries(content.nodes)) {
    if (key !== node.id) {
      errors.push(`Node key "${key}" does not match id "${node.id}"`);
    }
    if (!itemIds.has(node.output.itemId)) {
      errors.push(`Node "${node.id}" references unknown item "${node.output.itemId}"`);
    }
    if (!isPositiveInt(node.output.quantity)) {
      errors.push(`Node "${node.id}" output quantity must be positive integer`);
    }
    if (!isPositiveInt(node.baseDurationMs) || !isPositiveInt(node.maxCharges) || !isPositiveInt(node.respawnMs)) {
      errors.push(`Node "${node.id}" duration/charges/respawn must be positive integers`);
    }
  }

  for (const [key, recipe] of Object.entries(content.recipes)) {
    if (key !== recipe.id) {
      errors.push(`Recipe key "${key}" does not match id "${recipe.id}"`);
    }
    if (!isPositiveInt(recipe.baseDurationMs)) {
      errors.push(`Recipe "${recipe.id}" duration must be positive integer`);
    }
    for (const input of recipe.inputs) {
      if (!itemIds.has(input.itemId)) {
        errors.push(`Recipe "${recipe.id}" references unknown input "${input.itemId}"`);
      }
      if (!isPositiveInt(input.quantity)) {
        errors.push(`Recipe "${recipe.id}" input quantity must be positive integer`);
      }
    }
    if (!itemIds.has(recipe.output.itemId)) {
      errors.push(`Recipe "${recipe.id}" references unknown output "${recipe.output.itemId}"`);
    }
    if (!isPositiveInt(recipe.output.quantity)) {
      errors.push(`Recipe "${recipe.id}" output quantity must be positive integer`);
    }
  }

  for (const [key, enemy] of Object.entries(content.enemies)) {
    if (key !== enemy.id) {
      errors.push(`Enemy key "${key}" does not match id "${enemy.id}"`);
    }
    if (!isPositiveInt(enemy.maxHp) || !isPositiveInt(enemy.attackIntervalMs)) {
      errors.push(`Enemy "${enemy.id}" maxHp/attackIntervalMs must be positive integers`);
    }
    let maxEntries = 0;
    for (const entry of enemy.rewards.guaranteed) {
      maxEntries += 1;
      if (!itemIds.has(entry.itemId)) {
        errors.push(`Enemy "${enemy.id}" guaranteed reward unknown item "${entry.itemId}"`);
      }
      if (!isPositiveInt(entry.quantity)) {
        errors.push(`Enemy "${enemy.id}" guaranteed reward quantity must be positive integer`);
      }
    }
    for (const entry of enemy.rewards.independent) {
      maxEntries += 1;
      if (!itemIds.has(entry.itemId)) {
        errors.push(`Enemy "${enemy.id}" independent reward unknown item "${entry.itemId}"`);
      }
      if (!isPositiveInt(entry.quantity)) {
        errors.push(`Enemy "${enemy.id}" independent reward quantity must be positive integer`);
      }
      if (!(entry.chance > 0 && entry.chance <= 1)) {
        errors.push(`Enemy "${enemy.id}" independent reward chance must be in (0, 1]`);
      }
    }
    for (const pool of enemy.rewards.weighted) {
      if (!isPositiveInt(pool.draws)) {
        errors.push(`Enemy "${enemy.id}" weighted pool draws must be positive integer`);
      }
      maxEntries += pool.draws;
      for (const entry of pool.entries) {
        if (!itemIds.has(entry.itemId)) {
          errors.push(`Enemy "${enemy.id}" weighted reward unknown item "${entry.itemId}"`);
        }
        if (!isPositiveInt(entry.quantity)) {
          errors.push(`Enemy "${enemy.id}" weighted reward quantity must be positive integer`);
        }
        if (!(entry.weight > 0)) {
          errors.push(`Enemy "${enemy.id}" weighted reward weight must be > 0`);
        }
      }
    }
    if (maxEntries > RULES.pendingLootMaxEntries) {
      errors.push(
        `Enemy "${enemy.id}" max reward entries (${maxEntries}) exceeds pendingLootMaxEntries (${RULES.pendingLootMaxEntries})`
      );
    }
  }

  for (const [key, skill] of Object.entries(content.combatSkills)) {
    if (key !== skill.id) {
      errors.push(`CombatSkill key "${key}" does not match id "${skill.id}"`);
    }
    if (!isPositiveInt(skill.durationMs)) {
      errors.push(`CombatSkill "${skill.id}" durationMs must be positive integer`);
    }
  }

  return errors;
}
