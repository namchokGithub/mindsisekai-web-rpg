export type ItemId =
  | 'iron_ore'
  | 'oak_wood'
  | 'iron_ingot'
  | 'slime_gel'
  | 'raw_fish'
  | 'herb'
  | 'wheat_seed'
  | 'wheat'
  | 'grilled_fish'
  | 'healing_potion'
  | 'iron_pickaxe'
  | 'iron_axe'
  | 'iron_sword';

export type NodeId = 'starter_ore_vein' | 'starter_oak_tree' | 'starter_pond';

export type RecipeId =
  | 'smelt_iron_ingot'
  | 'craft_iron_pickaxe'
  | 'craft_iron_axe'
  | 'craft_iron_sword'
  | 'cook_grilled_fish'
  | 'brew_healing_potion';

export type EnemyId = 'green_slime' | 'cave_beetle' | 'ancient_guardian';

export type AreaId = 'starting_home' | 'whispering_forest' | 'iron_cavern' | 'ancient_ruins';
export type DungeonId = 'ruins_dungeon';
export type QuestId = 'q_first_tools' | 'q_first_harvest' | 'q_first_victory';
export type AchievementId = 'first_gather' | 'first_craft' | 'first_victory' | 'first_boss_clear';

export type CombatSkillId = 'basic_attack' | 'slash' | 'guard';

export type EquipSlot = 'weapon' | 'pickaxe' | 'axe';

export type OriginId = 'wanderer' | 'human' | 'dwarf' | 'beastkin';
export type ClassId = 'unclassified' | 'warrior' | 'artisan' | 'gatherer';
export type SkillTreeNodeId =
  | 'root'
  | 'combat_atk'
  | 'combat_arm'
  | 'surv_hp'
  | 'surv_hp2'
  | 'gath_spd'
  | 'gath_fish'
  | 'prod_spd'
  | 'prod_adv';

export type ItemRarity = 'common' | 'uncommon';
export type AffixId = 'sturdy' | 'sharp' | 'swift';

export type SkillTrack =
  | 'mining'
  | 'woodcutting'
  | 'fishing'
  | 'farming'
  | 'smithing'
  | 'crafting'
  | 'cooking'
  | 'alchemy'
  | 'combat';

export type ModifierStat =
  | 'attack'
  | 'armor'
  | 'maxHp'
  | 'miningSpeed'
  | 'woodcuttingSpeed'
  | 'fishingSpeed'
  | 'productionSpeed';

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
  readonly kind: 'material' | 'equipment' | 'consumable';
  readonly equipSlot?: EquipSlot;
  readonly modifiers?: readonly ModifierDef[];
  readonly healAmount?: number;
}

export interface WeightedCatchEntry {
  readonly itemId: ItemId;
  readonly quantity: number;
  readonly weight: number;
}

export interface NodeDef {
  readonly id: NodeId;
  readonly name: string;
  readonly skill: 'mining' | 'woodcutting' | 'fishing';
  readonly speedStat: ModifierStat;
  readonly baseDurationMs: number;
  readonly output: ItemQty;
  readonly weightedOutputs?: readonly WeightedCatchEntry[];
  readonly characterExp: number;
  readonly skillExp: number;
  readonly maxCharges: number;
  readonly respawnMs: number;
}

export interface RecipeDef {
  readonly id: RecipeId;
  readonly name: string;
  readonly skill: 'smithing' | 'crafting' | 'cooking' | 'alchemy';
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
  readonly boss?: {
    readonly phase2HpRatio: number;
    readonly telegraphSkillId: 'quake_slam';
    readonly telegraphDurationMs: number;
    readonly coefficient: number;
    readonly cooldownMs: number;
  };
  readonly rewards: RewardTable;
  readonly characterExp: number;
  readonly combatExp: number;
}

export interface AreaDef {
  readonly id: AreaId;
  readonly name: string;
  readonly minCharacterLevel: number;
  readonly nodes: readonly NodeId[];
  readonly enemies: readonly EnemyId[];
  readonly dungeonId: DungeonId | null;
}

export interface DungeonDef {
  readonly id: DungeonId;
  readonly name: string;
  readonly areaId: AreaId;
  readonly minCharacterLevel: number;
  readonly stages: readonly EnemyId[];
}

export interface QuestDef {
  readonly id: QuestId;
  readonly npcName: string;
  readonly title: string;
  readonly description: string;
  readonly turnInItem?: ItemQty;
  readonly targetCount: number;
  readonly rewardGold: number;
  readonly rewardCharExp: number;
  readonly rewardItems: readonly ItemQty[];
}

export interface AchievementDef {
  readonly id: AchievementId;
  readonly title: string;
  readonly description: string;
}

export interface CombatSkillDef {
  readonly id: CombatSkillId;
  readonly name: string;
  readonly durationMs: number;
  readonly cooldownMs: number;
  readonly coefficient: number;
  readonly appliesGuarded: boolean;
}

export interface OriginDef {
  readonly id: OriginId;
  readonly name: string;
  readonly selectable: boolean;
  readonly modifiers: readonly ModifierDef[];
}

export interface ClassDef {
  readonly id: ClassId;
  readonly name: string;
  readonly minCharacterLevel: number;
  readonly modifiers: readonly ModifierDef[];
}

export interface SkillTreeNodeDef {
  readonly id: SkillTreeNodeId;
  readonly name: string;
  readonly branch: 'root' | 'combat' | 'survival' | 'gathering' | 'production';
  readonly parentId: SkillTreeNodeId | null;
  readonly cost: number;
  readonly modifiers: readonly ModifierDef[];
}

export interface AffixDef {
  readonly id: AffixId;
  readonly name: string;
  readonly modifiers: readonly ModifierDef[];
}

export interface MasteryMilestoneDef {
  readonly track: SkillTrack;
  readonly requiredLevel: number;
  readonly name: string;
  readonly modifiers: readonly ModifierDef[];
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

export interface BagUpgradeDef {
  readonly gold: number;
  readonly items: readonly { readonly itemId: ItemId; readonly quantity: number }[];
}

export const RULES = deepFreeze({
  schemaVersion: 7 as const,
  contentVersion: 1,
  recentActionIdLimit: 256,
  eventLogLimit: 20000,
  startingGold: 20,
  rebirthMinCharacterLevel: 5,
  legacyBmax: 0.5,
  legacyK: 4,
  originId: 'wanderer' as OriginId,
  originName: 'Wanderer (Fixed Origin)',
  inventorySlotCount: 8,
  /** Allowed bag sizes; index = bag tier. Upgrades persist through rebirth. */
  bagSlotTiers: [8, 12, 16, 20] as readonly number[],
  /** Cost to go from tier i to tier i + 1 (materials taken from the bag). */
  bagUpgrades: [
    { gold: 40, items: [{ itemId: 'oak_wood' as ItemId, quantity: 5 }] },
    {
      gold: 120,
      items: [
        { itemId: 'iron_ingot' as ItemId, quantity: 3 },
        { itemId: 'slime_gel' as ItemId, quantity: 3 },
      ],
    },
    {
      gold: 300,
      items: [
        { itemId: 'iron_ingot' as ItemId, quantity: 6 },
        { itemId: 'slime_gel' as ItemId, quantity: 5 },
      ],
    },
  ] as readonly BagUpgradeDef[],
  homeStorageSlotCount: 8,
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
  /**
   * Largest wall-clock gap one foreground auto tick may catch up (hidden-tab timer throttling).
   * Longer gaps (sleep/resume) go through offline reconciliation, or pause without consent.
   */
  foregroundCatchUpMaxMs: 2 * 60 * 1000,
  checkpointCadenceMs: 1000,
  queueMaxEntries: 5,
  autoCombatGuardHpRatio: 0.4,
  defaultAutoCombatStopHpRatio: 0.25,
  farmPlotCount: 2,
  wheatGrowthMs: 15000,
  harvestDurationMs: 1500,
  harvestYieldQty: 2,
  harvestCharExp: 10,
  harvestFarmingExp: 8,
  worldPhaseDurationMs: 60000,
  enhancementMaxLevel: 3,
  uncommonRarityChance: 0.25,
  forgeMaxLevel: 2,
});

export const CONTENT = deepFreeze({
  items: {
    iron_ore: { id: 'iron_ore', name: 'Iron Ore', kind: 'material' },
    oak_wood: { id: 'oak_wood', name: 'Oak Wood', kind: 'material' },
    iron_ingot: { id: 'iron_ingot', name: 'Iron Ingot', kind: 'material' },
    slime_gel: { id: 'slime_gel', name: 'Slime Gel', kind: 'material' },
    raw_fish: { id: 'raw_fish', name: 'Raw Fish', kind: 'material' },
    herb: { id: 'herb', name: 'Herb', kind: 'material' },
    wheat_seed: { id: 'wheat_seed', name: 'Wheat Seed', kind: 'material' },
    wheat: { id: 'wheat', name: 'Wheat', kind: 'material' },
    grilled_fish: {
      id: 'grilled_fish',
      name: 'Grilled Fish',
      kind: 'consumable',
      healAmount: 20,
    },
    healing_potion: {
      id: 'healing_potion',
      name: 'Healing Potion',
      kind: 'consumable',
      healAmount: 35,
    },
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
      maxCharges: 3,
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
    starter_pond: {
      id: 'starter_pond',
      name: 'Starter Pond',
      skill: 'fishing',
      speedStat: 'fishingSpeed',
      baseDurationMs: 4500,
      output: { itemId: 'raw_fish', quantity: 1 },
      weightedOutputs: [
        { itemId: 'raw_fish', quantity: 1, weight: 80 },
        { itemId: 'herb', quantity: 1, weight: 20 },
      ],
      characterExp: 10,
      skillExp: 5,
      maxCharges: 3,
      respawnMs: 10000,
    },
  } as Record<NodeId, NodeDef>,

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
    cook_grilled_fish: {
      id: 'cook_grilled_fish',
      name: 'Cook Grilled Fish',
      skill: 'cooking',
      inputs: [{ itemId: 'raw_fish', quantity: 1 }],
      output: { itemId: 'grilled_fish', quantity: 1 },
      baseDurationMs: 3000,
      characterExp: 8,
      skillExp: 6,
    },
    brew_healing_potion: {
      id: 'brew_healing_potion',
      name: 'Brew Healing Potion',
      skill: 'alchemy',
      inputs: [
        { itemId: 'herb', quantity: 1 },
        { itemId: 'slime_gel', quantity: 1 },
      ],
      output: { itemId: 'healing_potion', quantity: 1 },
      baseDurationMs: 3500,
      characterExp: 10,
      skillExp: 8,
    },
  } as Record<RecipeId, RecipeDef>,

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
    ancient_guardian: {
      id: 'ancient_guardian',
      name: 'Ancient Guardian',
      maxHp: 110,
      attack: 14,
      armor: 8,
      attackIntervalMs: 2400,
      special: null,
      boss: {
        phase2HpRatio: 0.5,
        telegraphSkillId: 'quake_slam',
        telegraphDurationMs: 3000,
        coefficient: 2.0,
        cooldownMs: 8000,
      },
      rewards: {
        guaranteed: [
          { itemId: 'iron_ingot', quantity: 2 },
          { itemId: 'slime_gel', quantity: 2 },
        ],
        independent: [],
        weighted: [],
      },
      characterExp: 80,
      combatExp: 40,
    },
  } as Record<EnemyId, EnemyDef>,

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
  } as Record<CombatSkillId, CombatSkillDef>,

  origins: {
    wanderer: { id: 'wanderer', name: 'Wanderer (Legacy)', selectable: false, modifiers: [] },
    human: {
      id: 'human',
      name: 'Human',
      selectable: true,
      modifiers: [
        { stat: 'maxHp', kind: 'flat', value: 10 },
        { stat: 'attack', kind: 'flat', value: 1 },
      ],
    },
    dwarf: {
      id: 'dwarf',
      name: 'Dwarf',
      selectable: true,
      modifiers: [
        { stat: 'miningSpeed', kind: 'additiveRate', value: 0.15 },
        { stat: 'armor', kind: 'flat', value: 1 },
      ],
    },
    beastkin: {
      id: 'beastkin',
      name: 'Beastkin',
      selectable: true,
      modifiers: [
        { stat: 'woodcuttingSpeed', kind: 'additiveRate', value: 0.15 },
        { stat: 'fishingSpeed', kind: 'additiveRate', value: 0.15 },
      ],
    },
  } as Record<OriginId, OriginDef>,

  classes: {
    unclassified: {
      id: 'unclassified',
      name: 'Unclassified',
      minCharacterLevel: 1,
      modifiers: [],
    },
    warrior: {
      id: 'warrior',
      name: 'Warrior',
      minCharacterLevel: 2,
      modifiers: [
        { stat: 'attack', kind: 'flat', value: 4 },
        { stat: 'armor', kind: 'flat', value: 2 },
      ],
    },
    artisan: {
      id: 'artisan',
      name: 'Artisan',
      minCharacterLevel: 2,
      modifiers: [{ stat: 'productionSpeed', kind: 'additiveRate', value: 0.2 }],
    },
    gatherer: {
      id: 'gatherer',
      name: 'Gatherer',
      minCharacterLevel: 2,
      modifiers: [
        { stat: 'miningSpeed', kind: 'additiveRate', value: 0.2 },
        { stat: 'woodcuttingSpeed', kind: 'additiveRate', value: 0.2 },
        { stat: 'fishingSpeed', kind: 'additiveRate', value: 0.2 },
      ],
    },
  } as Record<ClassId, ClassDef>,

  skillTree: {
    root: { id: 'root', name: 'Awakening Root', branch: 'root', parentId: null, cost: 0, modifiers: [] },
    combat_atk: {
      id: 'combat_atk',
      name: 'Blade Mastery',
      branch: 'combat',
      parentId: 'root',
      cost: 1,
      modifiers: [{ stat: 'attack', kind: 'flat', value: 3 }],
    },
    combat_arm: {
      id: 'combat_arm',
      name: 'Iron Guard',
      branch: 'combat',
      parentId: 'combat_atk',
      cost: 1,
      modifiers: [{ stat: 'armor', kind: 'flat', value: 2 }],
    },
    surv_hp: {
      id: 'surv_hp',
      name: 'Vitality I',
      branch: 'survival',
      parentId: 'root',
      cost: 1,
      modifiers: [{ stat: 'maxHp', kind: 'flat', value: 15 }],
    },
    surv_hp2: {
      id: 'surv_hp2',
      name: 'Vitality II',
      branch: 'survival',
      parentId: 'surv_hp',
      cost: 2,
      modifiers: [{ stat: 'maxHp', kind: 'flat', value: 25 }],
    },
    gath_spd: {
      id: 'gath_spd',
      name: 'Steady Hands',
      branch: 'gathering',
      parentId: 'root',
      cost: 1,
      modifiers: [
        { stat: 'miningSpeed', kind: 'additiveRate', value: 0.15 },
        { stat: 'woodcuttingSpeed', kind: 'additiveRate', value: 0.15 },
      ],
    },
    gath_fish: {
      id: 'gath_fish',
      name: 'Angler Focus',
      branch: 'gathering',
      parentId: 'gath_spd',
      cost: 1,
      modifiers: [{ stat: 'fishingSpeed', kind: 'additiveRate', value: 0.2 }],
    },
    prod_spd: {
      id: 'prod_spd',
      name: 'Efficient Craft I',
      branch: 'production',
      parentId: 'root',
      cost: 1,
      modifiers: [{ stat: 'productionSpeed', kind: 'additiveRate', value: 0.15 }],
    },
    prod_adv: {
      id: 'prod_adv',
      name: 'Efficient Craft II',
      branch: 'production',
      parentId: 'prod_spd',
      cost: 2,
      modifiers: [{ stat: 'productionSpeed', kind: 'additiveRate', value: 0.25 }],
    },
  } as Record<SkillTreeNodeId, SkillTreeNodeDef>,

  affixes: {
    sturdy: {
      id: 'sturdy',
      name: 'Sturdy',
      modifiers: [{ stat: 'armor', kind: 'flat', value: 1 }],
    },
    sharp: {
      id: 'sharp',
      name: 'Sharp',
      modifiers: [{ stat: 'attack', kind: 'flat', value: 2 }],
    },
    swift: {
      id: 'swift',
      name: 'Swift',
      modifiers: [
        { stat: 'miningSpeed', kind: 'additiveRate', value: 0.1 },
        { stat: 'woodcuttingSpeed', kind: 'additiveRate', value: 0.1 },
      ],
    },
  } as Record<AffixId, AffixDef>,

  masteries: [
    {
      track: 'mining',
      requiredLevel: 2,
      name: 'Mining Mastery I',
      modifiers: [{ stat: 'miningSpeed', kind: 'additiveRate', value: 0.1 }],
    },
    {
      track: 'woodcutting',
      requiredLevel: 2,
      name: 'Woodcutting Mastery I',
      modifiers: [{ stat: 'woodcuttingSpeed', kind: 'additiveRate', value: 0.1 }],
    },
    {
      track: 'fishing',
      requiredLevel: 2,
      name: 'Fishing Mastery I',
      modifiers: [{ stat: 'fishingSpeed', kind: 'additiveRate', value: 0.1 }],
    },
    {
      track: 'smithing',
      requiredLevel: 2,
      name: 'Smithing Mastery I',
      modifiers: [{ stat: 'productionSpeed', kind: 'additiveRate', value: 0.1 }],
    },
    {
      track: 'crafting',
      requiredLevel: 2,
      name: 'Crafting Mastery I',
      modifiers: [{ stat: 'productionSpeed', kind: 'additiveRate', value: 0.1 }],
    },
    {
      track: 'combat',
      requiredLevel: 2,
      name: 'Combat Mastery I',
      modifiers: [{ stat: 'attack', kind: 'flat', value: 2 }],
    },
  ] as readonly MasteryMilestoneDef[],

  merchantBuyPrices: {
    wheat_seed: 5,
    herb: 8,
  } as Partial<Record<ItemId, number>>,

  merchantSellPrices: {
    iron_ore: 4,
    oak_wood: 3,
    iron_ingot: 10,
    slime_gel: 6,
    raw_fish: 5,
    herb: 4,
    wheat_seed: 2,
    wheat: 4,
    grilled_fish: 12,
    healing_potion: 18,
    iron_pickaxe: 25,
    iron_axe: 25,
    iron_sword: 25,
  } as Record<ItemId, number>,

  areas: {
    starting_home: {
      id: 'starting_home',
      name: 'Starting Area / Home',
      minCharacterLevel: 1,
      nodes: ['starter_ore_vein', 'starter_oak_tree', 'starter_pond'],
      enemies: ['green_slime'],
      dungeonId: null,
    },
    whispering_forest: {
      id: 'whispering_forest',
      name: 'Whispering Forest',
      minCharacterLevel: 1,
      nodes: ['starter_oak_tree'],
      enemies: ['green_slime'],
      dungeonId: null,
    },
    iron_cavern: {
      id: 'iron_cavern',
      name: 'Iron Cavern',
      minCharacterLevel: 2,
      nodes: ['starter_ore_vein'],
      enemies: ['cave_beetle'],
      dungeonId: null,
    },
    ancient_ruins: {
      id: 'ancient_ruins',
      name: 'Ancient Ruins',
      minCharacterLevel: 3,
      nodes: [],
      enemies: ['cave_beetle'],
      dungeonId: 'ruins_dungeon',
    },
  } as Record<AreaId, AreaDef>,

  dungeons: {
    ruins_dungeon: {
      id: 'ruins_dungeon',
      name: 'Ruins Sanctum',
      areaId: 'ancient_ruins',
      minCharacterLevel: 3,
      stages: ['cave_beetle', 'ancient_guardian'],
    },
  } as Record<DungeonId, DungeonDef>,

  quests: {
    q_first_tools: {
      id: 'q_first_tools',
      npcName: 'Guide',
      title: 'First Tools',
      description: 'Craft an Iron Pickaxe.',
      targetCount: 1,
      rewardGold: 30,
      rewardCharExp: 25,
      rewardItems: [],
    },
    q_first_harvest: {
      id: 'q_first_harvest',
      npcName: 'Guide',
      title: 'First Harvest',
      description: 'Deliver 2 Wheat from your bag.',
      turnInItem: { itemId: 'wheat', quantity: 2 },
      targetCount: 1,
      rewardGold: 25,
      rewardCharExp: 20,
      rewardItems: [{ itemId: 'wheat_seed', quantity: 2 }],
    },
    q_first_victory: {
      id: 'q_first_victory',
      npcName: 'Blacksmith',
      title: 'First Victory',
      description: 'Defeat 1 Green Slime.',
      targetCount: 1,
      rewardGold: 30,
      rewardCharExp: 25,
      rewardItems: [{ itemId: 'iron_ingot', quantity: 1 }],
    },
  } as Record<QuestId, QuestDef>,

  achievements: {
    first_gather: {
      id: 'first_gather',
      title: 'First Gather',
      description: 'Complete your first gathering action.',
    },
    first_craft: {
      id: 'first_craft',
      title: 'First Craft',
      description: 'Complete your first production recipe.',
    },
    first_victory: {
      id: 'first_victory',
      title: 'First Victory',
      description: 'Defeat your first monster.',
    },
    first_boss_clear: {
      id: 'first_boss_clear',
      title: 'Guardian Vanquished',
      description: 'Defeat the Ancient Guardian in Ruins Sanctum.',
    },
  } as Record<AchievementId, AchievementDef>,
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
    if (item.kind === 'consumable' && !isPositiveInt(item.healAmount)) {
      errors.push(`Consumable item "${item.id}" missing positive healAmount`);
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
    if (node.weightedOutputs) {
      for (const entry of node.weightedOutputs) {
        if (!itemIds.has(entry.itemId)) {
          errors.push(`Node "${node.id}" weighted output unknown item "${entry.itemId}"`);
        }
        if (!isPositiveInt(entry.quantity) || !(entry.weight > 0)) {
          errors.push(`Node "${node.id}" weighted output invalid qty/weight`);
        }
      }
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

  // Validate Skill Tree: single root, valid parents, no cycles
  const treeNodes = content.skillTree;
  const roots = Object.values(treeNodes).filter((n) => n.parentId === null);
  if (roots.length !== 1 || roots[0]?.id !== 'root') {
    errors.push('SkillTree must have exactly one root node with id "root"');
  }
  for (const node of Object.values(treeNodes)) {
    const visited = new Set<string>([node.id]);
    let cursor = node.parentId;
    while (cursor !== null) {
      if (visited.has(cursor)) {
        errors.push(`SkillTree cycle detected involving "${node.id}"`);
        break;
      }
      visited.add(cursor);
      const parent = treeNodes[cursor];
      if (!parent) {
        errors.push(`SkillTree node "${node.id}" references missing parent "${cursor}"`);
        break;
      }
      cursor = parent.parentId;
    }
  }

  return errors;
}
