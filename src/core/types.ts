import type {
  AchievementId,
  AffixId,
  AreaId,
  ClassId,
  CombatSkillId,
  DungeonId,
  EnemyId,
  EquipSlot,
  ItemId,
  ItemQty,
  ItemRarity,
  NodeId,
  OriginId,
  QuestId,
  RecipeId,
  SkillTrack,
  SkillTreeNodeId,
} from './content';
import type { ExpTrack } from './progression';
import type { CommittedEvent } from './events';
import type { RngState } from './rng';

export type { ExpTrack };

export interface StackItem {
  kind: 'stack';
  itemId: ItemId;
  quantity: number;
}

export interface EquipmentInstance {
  kind: 'equipment';
  itemId: ItemId;
  instanceId: string;
  rarity?: ItemRarity;
  affixId?: AffixId | null;
  enhancementLevel?: number;
}

export type InventoryItem = StackItem | EquipmentInstance;

export interface InventoryState {
  slots: Array<InventoryItem | null>;
}

export interface NodeState {
  charges: number;
  respawnRemainingMs: number;
}

export type ActivityStatus = 'idle' | 'running' | 'paused';
export type ActivityKind = 'gather' | 'craft' | 'harvest';
export type RepeatMode = 'once' | 'repeat_until_stop';

export type StopReason =
  | 'completed'
  | 'user_stopped'
  | 'inventory_full'
  | 'node_depleted'
  | 'lifecycle_paused'
  | 'missing_inputs'
  | 'pending_loot_unclaimed';

export interface ActivitySessionState {
  status: ActivityStatus;
  kind: ActivityKind | null;
  targetId: NodeId | RecipeId | string | null;
  actionId: string | null;
  repeat: RepeatMode;
  cycleIndex: number;
  elapsedMs: number;
  durationMs: number;
  lastStopReason: StopReason | null;
}

export interface PendingLootEntry {
  entryId: string;
  itemId: ItemId;
  quantity: number;
}

export interface PendingLootBundle {
  bundleId: string;
  sourceEncounterId: string;
  entries: PendingLootEntry[];
}

export interface EncounterState {
  encounterId: string;
  enemyId: EnemyId;
  status: 'running' | 'paused';
  enemyHp: number;
  playerAction: { skillId: CombatSkillId; remainingMs: number } | null;
  enemyAction: { skillId: 'enemy_attack' | 'shell_bash' | 'quake_slam'; remainingMs: number };
  enemyCooldownMs: number;
  guardedRemainingMs: number;
  bossPhase?: 1 | 2;
  telegraphing?: boolean;
}

export interface DungeonRunState {
  dungeonId: DungeonId;
  runId: string;
  stageIndex: number;
  awaitingContinue: boolean;
}

export interface WalletState {
  gold: number;
}

export interface WorldState {
  currentAreaId: AreaId;
  discoveredAreaIds: AreaId[];
}

export interface QuestProgressState {
  status: 'active' | 'ready' | 'claimed';
  progress: number;
}

export interface BestiaryEntry {
  discovered: boolean;
  defeated: number;
}

export interface RecordsState {
  bestiary: Partial<Record<EnemyId, BestiaryEntry>>;
  collection: ItemId[];
  achievements: AchievementId[];
  lifetimeClaimedAchievements: AchievementId[];
}

export interface RebirthHistoryEntry {
  lifeId: string;
  originId: OriginId;
  endedAtMs: number;
  characterLevel: number;
  bossCleared: boolean;
}

export interface RebirthState {
  count: number;
  lifeId: string;
  history: RebirthHistoryEntry[];
  /** Ancient Guardian defeated during the current life. Missing in older v7 saves = false. */
  bossClearedThisLife?: boolean;
}

export interface RebirthPreview {
  eligible: boolean;
  reasons: string[];
  revision: number;
  currentLifeId: string;
  nextLifeId: string;
  nextRebirthCount: number;
  legacyBonusBefore: number;
  legacyBonusAfter: number;
  hasPendingLoot: boolean;
  origins: OriginId[];
  keep: string[];
  lose: string[];
}

export interface AutoCombatStopRules {
  minHpRatio: number;
  stopOnPendingLoot: boolean;
  killGoal: number | null;
}

export interface AutoCombatState {
  enabled: boolean;
  stopRules: AutoCombatStopRules;
  killsCompleted: number;
  lastStopReason: string | null;
}

export interface QueueEntry {
  entryId: string;
  kind: 'gather' | 'craft';
  targetId: NodeId | RecipeId;
  repeat: RepeatMode;
  offlineAllowed: boolean;
}

export interface ActivityQueueState {
  entries: QueueEntry[];
  offlineAllowed: boolean;
  blockedReason: StopReason | null;
}

export interface SimulationCursor {
  wallMs: number;
}

export interface ReconciliationCheckpoint {
  id: string;
  targetWallMs: number;
  eligibleEndMs: number;
  processedMs: number;
}

export interface OfflineSummary {
  rawElapsedMs: number;
  eligibleMs: number;
  excludedMs: number;
  clockAnomaly: boolean;
  completedActions: number;
  itemsGained: ItemQty[];
  itemsConsumed: ItemQty[];
  characterExp: number;
  skillExp: Partial<Record<SkillTrack, number>>;
  stopReason: StopReason | null;
}

export type FarmPlotStatus = 'empty' | 'growing' | 'ready';

export interface FarmPlotState {
  plotId: number;
  status: FarmPlotStatus;
  cropId: 'wheat' | null;
  growthRemainingMs: number;
}

export interface HomeState {
  storage: InventoryState;
  forgeLevel: number;
  plots: FarmPlotState[];
}

export type DayPhase = 'Dawn' | 'Day' | 'Dusk' | 'Night';

export interface WorldTimeState {
  elapsedMs: number;
}

export interface SkillTreeState {
  allocatedNodeIds: SkillTreeNodeId[];
}

export interface CharacterState {
  name: string;
  originId: OriginId;
  classId: ClassId;
  level: number;
  exp: number;
  currentHp: number;
}

export interface GameState {
  schemaVersion: 7;
  saveId: string;
  revision: number;
  createdAtMs: number;
  lastUpdatedAtMs: number;
  character: CharacterState;
  skills: Record<SkillTrack, ExpTrack>;
  skillTree: SkillTreeState;
  inventory: InventoryState;
  equipment: Record<EquipSlot, EquipmentInstance | null>;
  home: HomeState;
  worldTime: WorldTimeState;
  wallet: WalletState;
  world: WorldState;
  dungeon: DungeonRunState | null;
  quests: Record<QuestId, QuestProgressState>;
  records: RecordsState;
  rebirth: RebirthState;
  nodes: Record<NodeId, NodeState>;
  activity: ActivitySessionState;
  encounter: EncounterState | null;
  cooldowns: Record<CombatSkillId, number>;
  pendingLoot: PendingLootBundle | null;
  rng: RngState;
  nextInstanceSeq: number;
  /** Bounded ring of recently registered session IDs (replay rejection). */
  recentActionIds: string[];
  /** Next committed-event sequence number for this save (never reset). */
  nextEventSeq: number;
  simulationCursor: SimulationCursor;
  offlineConsent: boolean;
  queue: ActivityQueueState;
  autoCombat: AutoCombatState;
  reconciliation: ReconciliationCheckpoint | null;
}

export interface SaveEnvelope {
  schemaVersion: 7;
  contentVersion: number;
  saveId: string;
  revision: number;
  savedAtMs: number;
  state: GameState;
}

export type GameStateV6 = Omit<GameState, 'schemaVersion' | 'recentActionIds' | 'nextEventSeq'> & {
  schemaVersion: 6;
  completedActionIds: string[];
};

export interface SaveEnvelopeV6 {
  schemaVersion: 6;
  saveId: string;
  revision: number;
  savedAtMs: number;
  state: GameStateV6;
}

export interface GameStateV5 {
  schemaVersion: 5;
  saveId: string;
  revision: number;
  createdAtMs: number;
  lastUpdatedAtMs: number;
  character: CharacterState;
  skills: Record<SkillTrack, ExpTrack>;
  skillTree: SkillTreeState;
  inventory: InventoryState;
  equipment: Record<EquipSlot, EquipmentInstance | null>;
  home: HomeState;
  worldTime: WorldTimeState;
  wallet: WalletState;
  world: WorldState;
  dungeon: DungeonRunState | null;
  quests: Record<QuestId, QuestProgressState>;
  records: {
    bestiary: Partial<Record<EnemyId, BestiaryEntry>>;
    collection: ItemId[];
    achievements: AchievementId[];
  };
  nodes: Record<NodeId, NodeState>;
  activity: ActivitySessionState;
  encounter: EncounterState | null;
  cooldowns: Record<CombatSkillId, number>;
  pendingLoot: PendingLootBundle | null;
  rng: RngState;
  nextInstanceSeq: number;
  completedActionIds: string[];
  simulationCursor: SimulationCursor;
  offlineConsent: boolean;
  queue: ActivityQueueState;
  autoCombat: AutoCombatState;
  reconciliation: ReconciliationCheckpoint | null;
}

export interface SaveEnvelopeV5 {
  schemaVersion: 5;
  saveId: string;
  revision: number;
  savedAtMs: number;
  state: GameStateV5;
}

export interface GameStateV4 {
  schemaVersion: 4;
  saveId: string;
  revision: number;
  createdAtMs: number;
  lastUpdatedAtMs: number;
  character: CharacterState;
  skills: Record<SkillTrack, ExpTrack>;
  skillTree: SkillTreeState;
  inventory: InventoryState;
  equipment: Record<EquipSlot, EquipmentInstance | null>;
  home: HomeState;
  worldTime: WorldTimeState;
  nodes: Record<NodeId, NodeState>;
  activity: ActivitySessionState;
  encounter: EncounterState | null;
  cooldowns: Record<CombatSkillId, number>;
  pendingLoot: PendingLootBundle | null;
  rng: RngState;
  nextInstanceSeq: number;
  completedActionIds: string[];
  simulationCursor: SimulationCursor;
  offlineConsent: boolean;
  queue: ActivityQueueState;
  autoCombat: AutoCombatState;
  reconciliation: ReconciliationCheckpoint | null;
}

export interface SaveEnvelopeV4 {
  schemaVersion: 4;
  saveId: string;
  revision: number;
  savedAtMs: number;
  state: GameStateV4;
}

// Legacy P0 (v1), P1 (v2), P2 (v3) shapes for deterministic migration chain v1 -> v2 -> v3 -> v4
export interface InventorySlotV1 {
  itemId: string;
  quantity: number;
}

export interface GameStateV1 {
  schemaVersion: 1;
  saveId: string;
  revision: number;
  createdAtMs: number;
  lastUpdatedAtMs: number;
  character: {
    name: string;
    originId: string;
    level: number;
    exp: number;
  };
  skills: {
    mining: { level: number; exp: number };
  };
  inventory: { slots: Array<InventorySlotV1 | null> };
  miningNode: { nodeId: string; charges: number; respawnRemainingMs: number };
  activity: {
    status: ActivityStatus;
    actionId: string | null;
    elapsedMs: number;
    lastStopReason: StopReason | null;
  };
  completedActionIds: string[];
}

export interface SaveEnvelopeV1 {
  schemaVersion: 1;
  saveId: string;
  revision: number;
  savedAtMs: number;
  state: GameStateV1;
}

export interface GameStateV2 {
  schemaVersion: 2;
  saveId: string;
  revision: number;
  createdAtMs: number;
  lastUpdatedAtMs: number;
  character: {
    name: string;
    originId: string;
    level: number;
    exp: number;
    currentHp: number;
  };
  skills: Record<'mining' | 'woodcutting' | 'smithing' | 'crafting' | 'combat', ExpTrack>;
  inventory: InventoryState;
  equipment: Record<EquipSlot, EquipmentInstance | null>;
  nodes: Record<'starter_ore_vein' | 'starter_oak_tree', NodeState>;
  activity: {
    status: ActivityStatus;
    kind: 'gather' | 'craft' | null;
    targetId: 'starter_ore_vein' | 'starter_oak_tree' | RecipeId | null;
    actionId: string | null;
    elapsedMs: number;
    durationMs: number;
    lastStopReason: StopReason | null;
  };
  encounter: EncounterState | null;
  cooldowns: Record<CombatSkillId, number>;
  pendingLoot: PendingLootBundle | null;
  rng: RngState;
  nextInstanceSeq: number;
  completedActionIds: string[];
}

export interface SaveEnvelopeV2 {
  schemaVersion: 2;
  saveId: string;
  revision: number;
  savedAtMs: number;
  state: GameStateV2;
}

export interface GameStateV3 {
  schemaVersion: 3;
  saveId: string;
  revision: number;
  createdAtMs: number;
  lastUpdatedAtMs: number;
  character: {
    name: string;
    originId: string;
    level: number;
    exp: number;
    currentHp: number;
  };
  skills: Record<'mining' | 'woodcutting' | 'smithing' | 'crafting' | 'combat', ExpTrack>;
  inventory: InventoryState;
  equipment: Record<EquipSlot, EquipmentInstance | null>;
  nodes: Record<'starter_ore_vein' | 'starter_oak_tree', NodeState>;
  activity: {
    status: ActivityStatus;
    kind: 'gather' | 'craft' | null;
    targetId: 'starter_ore_vein' | 'starter_oak_tree' | RecipeId | null;
    actionId: string | null;
    repeat: RepeatMode;
    cycleIndex: number;
    elapsedMs: number;
    durationMs: number;
    lastStopReason: StopReason | null;
  };
  encounter: EncounterState | null;
  cooldowns: Record<CombatSkillId, number>;
  pendingLoot: PendingLootBundle | null;
  rng: RngState;
  nextInstanceSeq: number;
  completedActionIds: string[];
  simulationCursor: SimulationCursor;
  offlineConsent: boolean;
  queue: ActivityQueueState;
  autoCombat: AutoCombatState;
  reconciliation: ReconciliationCheckpoint | null;
}

export interface SaveEnvelopeV3 {
  schemaVersion: 3;
  saveId: string;
  revision: number;
  savedAtMs: number;
  state: GameStateV3;
}

export type GameCommand =
  | { type: 'START_GATHERING'; nodeId: NodeId; actionId: string; repeat?: RepeatMode }
  | { type: 'START_CRAFT'; recipeId: RecipeId; actionId: string; repeat?: RepeatMode }
  | { type: 'SET_ACTIVITY_REPEAT'; repeat: RepeatMode }
  | { type: 'PAUSE_ACTIVITY'; reason?: 'user' | 'lifecycle' }
  | { type: 'RESUME_ACTIVITY' }
  | { type: 'STOP_ACTIVITY' }
  | { type: 'DISCARD_ITEM'; slotIndex: number; quantity: number }
  | { type: 'USE_ITEM'; slotIndex: number }
  | { type: 'EQUIP_ITEM'; slotIndex: number }
  | { type: 'UNEQUIP_ITEM'; equipSlot: EquipSlot }
  | { type: 'ENHANCE_ITEM'; target: { location: 'bag'; slotIndex: number } | { location: 'equipped'; equipSlot: EquipSlot } }
  | { type: 'SELECT_CLASS'; classId: ClassId }
  | { type: 'ALLOCATE_SKILL_NODE'; nodeId: SkillTreeNodeId }
  | { type: 'RESPEC_SKILL_TREE' }
  | { type: 'PLANT_SEED'; plotId: number }
  | { type: 'START_HARVEST'; plotId: number; actionId: string }
  | { type: 'DEPOSIT_TO_STORAGE'; bagSlotIndex: number; quantity?: number }
  | { type: 'WITHDRAW_FROM_STORAGE'; storageSlotIndex: number; quantity?: number }
  | { type: 'UPGRADE_FORGE' }
  | { type: 'UPGRADE_BAG' }
  | { type: 'SELECT_AREA'; areaId: AreaId }
  | { type: 'BUY_ITEM'; itemId: ItemId; quantity: number }
  | { type: 'SELL_ITEM'; slotIndex: number; quantity: number }
  | { type: 'START_DUNGEON'; dungeonId: DungeonId; runId: string }
  | { type: 'CONTINUE_DUNGEON' }
  | { type: 'ABANDON_DUNGEON' }
  | { type: 'CLAIM_QUEST'; questId: QuestId }
  | {
      type: 'CONFIRM_REBIRTH';
      previewRevision: number;
      originId: OriginId;
      confirmDiscardPendingLoot?: boolean;
    }
  | { type: 'START_ENCOUNTER'; enemyId: EnemyId; encounterId: string }
  | { type: 'USE_COMBAT_SKILL'; skillId: CombatSkillId }
  | { type: 'PAUSE_ENCOUNTER'; reason?: 'user' | 'lifecycle' }
  | { type: 'RESUME_ENCOUNTER' }
  | { type: 'RETREAT' }
  | { type: 'SET_AUTO_COMBAT'; enabled: boolean; stopRules?: Partial<AutoCombatStopRules> }
  | { type: 'CLAIM_PENDING_LOOT'; entryId?: string }
  | { type: 'DISCARD_PENDING_LOOT' }
  | {
      type: 'ENQUEUE_ACTIVITY';
      entryId: string;
      kind: 'gather' | 'craft';
      targetId: NodeId | RecipeId;
      repeat?: RepeatMode;
      offlineAllowed?: boolean;
    }
  | { type: 'REMOVE_QUEUE_ENTRY'; entryId: string }
  | { type: 'SKIP_QUEUE_HEAD' }
  | { type: 'RESUME_QUEUE' }
  | { type: 'SET_QUEUE_OFFLINE_ALLOWED'; allowed: boolean }
  | { type: 'SET_OFFLINE_CONSENT'; enabled: boolean }
  | { type: 'TICK'; deltaMs: number }
  // P0 command aliases (Plan Decision A9)
  | { type: 'START_MINING'; actionId: string; repeat?: RepeatMode }
  | { type: 'PAUSE_MINING'; reason?: 'user' | 'lifecycle' }
  | { type: 'RESUME_MINING' }
  | { type: 'STOP_MINING' };

export type DomainEvent =
  | {
      type: 'ACTIVITY_STARTED';
      kind: ActivityKind;
      targetId: NodeId | RecipeId | string;
      actionId: string;
      durationMs: number;
      timestampMs: number;
    }
  | {
      type: 'ACTIVITY_PAUSED';
      actionId: string;
      reason: 'user' | 'lifecycle';
      timestampMs: number;
    }
  | { type: 'ACTIVITY_RESUMED'; actionId: string; timestampMs: number }
  | {
      type: 'ACTIVITY_STOPPED';
      actionId: string | null;
      reason: StopReason;
      timestampMs: number;
    }
  | {
      type: 'ACTIVITY_COMPLETED';
      kind: ActivityKind;
      targetId: NodeId | RecipeId | string;
      actionId: string;
      itemsGained: ItemQty[];
      itemsConsumed: ItemQty[];
      characterExp: number;
      skill: SkillTrack;
      skillExp: number;
      timestampMs: number;
    }
  | { type: 'LEVEL_UP'; track: 'character' | SkillTrack; newLevel: number; timestampMs: number }
  | {
      type: 'ITEM_DISCARDED';
      slotIndex: number;
      itemId: ItemId;
      quantity: number;
      timestampMs: number;
    }
  | { type: 'ITEM_USED'; itemId: ItemId; healedAmount: number; currentHp: number; timestampMs: number }
  | { type: 'NODE_RESPAWNED'; nodeId: NodeId; charges: number; timestampMs: number }
  | { type: 'ITEM_EQUIPPED'; equipSlot: EquipSlot; instanceId: string; timestampMs: number }
  | { type: 'ITEM_UNEQUIPPED'; equipSlot: EquipSlot; instanceId: string; timestampMs: number }
  | { type: 'ITEM_ENHANCED'; instanceId: string; newLevel: number; timestampMs: number }
  | { type: 'CLASS_SELECTED'; classId: ClassId; timestampMs: number }
  | { type: 'SKILL_NODE_ALLOCATED'; nodeId: SkillTreeNodeId; timestampMs: number }
  | { type: 'SKILL_TREE_RESPECED'; refundedPoints: number; timestampMs: number }
  | { type: 'PLOT_PLANTED'; plotId: number; cropId: 'wheat'; timestampMs: number }
  | { type: 'PLOT_READY'; plotId: number; cropId: 'wheat'; timestampMs: number }
  | { type: 'STORAGE_TRANSFERRED'; direction: 'deposit' | 'withdraw'; itemId: ItemId; quantity: number; timestampMs: number }
  | { type: 'FORGE_UPGRADED'; newLevel: number; timestampMs: number }
  | { type: 'BAG_UPGRADED'; newSlotCount: number; goldSpent: number; timestampMs: number }
  | { type: 'AREA_SELECTED'; areaId: AreaId; timestampMs: number }
  | { type: 'MERCHANT_TRADE'; direction: 'buy' | 'sell'; itemId: ItemId; quantity: number; goldDelta: number; timestampMs: number }
  | { type: 'DUNGEON_STARTED'; dungeonId: DungeonId; runId: string; timestampMs: number }
  | { type: 'DUNGEON_STAGE_ADVANCED'; dungeonId: DungeonId; stageIndex: number; timestampMs: number }
  | { type: 'DUNGEON_COMPLETED'; dungeonId: DungeonId; runId: string; timestampMs: number }
  | { type: 'DUNGEON_ABANDONED'; dungeonId: DungeonId; runId: string; timestampMs: number }
  | { type: 'BOSS_TELEGRAPH'; enemyId: EnemyId; skillId: 'quake_slam'; durationMs: number; timestampMs: number }
  | { type: 'QUEST_CLAIMED'; questId: QuestId; goldGained: number; charExpGained: number; timestampMs: number }
  | { type: 'ACHIEVEMENT_UNLOCKED'; achievementId: AchievementId; timestampMs: number }
  | {
      type: 'REBIRTH_COMPLETED';
      previousLifeId: string;
      newLifeId: string;
      rebirthCount: number;
      originId: OriginId;
      legacyBonus: number;
      timestampMs: number;
    }
  | { type: 'ENCOUNTER_STARTED'; encounterId: string; enemyId: EnemyId; timestampMs: number }
  | {
      type: 'COMBAT_ACTION_RESOLVED';
      actor: 'player' | 'enemy';
      skillId: string;
      damage: number;
      targetHpAfter: number;
      timestampMs: number;
    }
  | { type: 'STATUS_CHANGED'; status: 'guarded'; active: boolean; timestampMs: number }
  | {
      type: 'ENCOUNTER_ENDED';
      encounterId: string;
      enemyId: EnemyId;
      outcome: 'victory' | 'defeat' | 'retreat';
      characterExp: number;
      combatExp: number;
      itemsGained: ItemQty[];
      pendingLootCreated: boolean;
      timestampMs: number;
    }
  | { type: 'PENDING_LOOT_CLAIMED'; entryIds: string[]; itemsClaimed: ItemQty[]; timestampMs: number }
  | { type: 'PENDING_LOOT_DISCARDED'; entryIds: string[]; timestampMs: number }
  | { type: 'QUEUE_UPDATED'; length: number; blockedReason: StopReason | null; timestampMs: number }
  | { type: 'AUTO_COMBAT_STOPPED'; reason: string; timestampMs: number }
  | { type: 'SYSTEM_NOTE'; message: string; timestampMs: number };

export type TransactionResult =
  | { ok: true; nextState: GameState; events: CommittedEvent[] }
  | { ok: false; reason: string };
