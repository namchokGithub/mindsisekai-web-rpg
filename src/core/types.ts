import type {
  CombatSkillId,
  EnemyId,
  EquipSlot,
  ItemId,
  ItemQty,
  NodeId,
  RecipeId,
  SkillTrack,
} from './content';
import type { ExpTrack } from './progression';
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
export type ActivityKind = 'gather' | 'craft';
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
  targetId: NodeId | RecipeId | null;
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
  enemyAction: { skillId: 'enemy_attack' | 'shell_bash'; remainingMs: number };
  enemyCooldownMs: number;
  guardedRemainingMs: number;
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
  kind: ActivityKind;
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

export interface CharacterState {
  name: string;
  originId: string;
  level: number;
  exp: number;
  currentHp: number;
}

export interface GameState {
  schemaVersion: 3;
  saveId: string;
  revision: number;
  createdAtMs: number;
  lastUpdatedAtMs: number;
  character: CharacterState;
  skills: Record<SkillTrack, ExpTrack>;
  inventory: InventoryState;
  equipment: Record<EquipSlot, EquipmentInstance | null>;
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

export interface SaveEnvelope {
  schemaVersion: 3;
  saveId: string;
  revision: number;
  savedAtMs: number;
  state: GameState;
}

// Legacy P0 (schemaVersion: 1) & P1 (schemaVersion: 2) shapes kept strictly for deterministic migration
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
    mining: {
      level: number;
      exp: number;
    };
  };
  inventory: {
    slots: Array<InventorySlotV1 | null>;
  };
  miningNode: {
    nodeId: string;
    charges: number;
    respawnRemainingMs: number;
  };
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
  character: CharacterState;
  skills: Record<SkillTrack, ExpTrack>;
  inventory: InventoryState;
  equipment: Record<EquipSlot, EquipmentInstance | null>;
  nodes: Record<NodeId, NodeState>;
  activity: {
    status: ActivityStatus;
    kind: ActivityKind | null;
    targetId: NodeId | RecipeId | null;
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

export type GameCommand =
  | { type: 'START_GATHERING'; nodeId: NodeId; actionId: string; repeat?: RepeatMode }
  | { type: 'START_CRAFT'; recipeId: RecipeId; actionId: string; repeat?: RepeatMode }
  | { type: 'SET_ACTIVITY_REPEAT'; repeat: RepeatMode }
  | { type: 'PAUSE_ACTIVITY'; reason?: 'user' | 'lifecycle' }
  | { type: 'RESUME_ACTIVITY' }
  | { type: 'STOP_ACTIVITY' }
  | { type: 'DISCARD_ITEM'; slotIndex: number; quantity: number }
  | { type: 'EQUIP_ITEM'; slotIndex: number }
  | { type: 'UNEQUIP_ITEM'; equipSlot: EquipSlot }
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
      kind: ActivityKind;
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
      targetId: NodeId | RecipeId;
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
      targetId: NodeId | RecipeId;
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
  | { type: 'NODE_RESPAWNED'; nodeId: NodeId; charges: number; timestampMs: number }
  | { type: 'ITEM_EQUIPPED'; equipSlot: EquipSlot; instanceId: string; timestampMs: number }
  | { type: 'ITEM_UNEQUIPPED'; equipSlot: EquipSlot; instanceId: string; timestampMs: number }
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
      outcome: 'victory' | 'defeat' | 'retreat';
      characterExp: number;
      combatExp: number;
      itemsGained: ItemQty[];
      pendingLootCreated: boolean;
      timestampMs: number;
    }
  | { type: 'PENDING_LOOT_CLAIMED'; entryIds: string[]; timestampMs: number }
  | { type: 'PENDING_LOOT_DISCARDED'; entryIds: string[]; timestampMs: number }
  | { type: 'QUEUE_UPDATED'; length: number; blockedReason: StopReason | null; timestampMs: number }
  | { type: 'AUTO_COMBAT_STOPPED'; reason: string; timestampMs: number }
  | { type: 'SYSTEM_NOTE'; message: string; timestampMs: number };

export type TransactionResult =
  | { ok: true; nextState: GameState; events: DomainEvent[] }
  | { ok: false; reason: string };
