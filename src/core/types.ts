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

export interface CharacterState {
  name: string;
  originId: string;
  level: number;
  exp: number;
  currentHp: number;
}

export interface GameState {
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
  activity: ActivitySessionState;
  encounter: EncounterState | null;
  cooldowns: Record<CombatSkillId, number>;
  pendingLoot: PendingLootBundle | null;
  rng: RngState;
  nextInstanceSeq: number;
  completedActionIds: string[];
}

export interface SaveEnvelope {
  schemaVersion: 2;
  saveId: string;
  revision: number;
  savedAtMs: number;
  state: GameState;
}

// Legacy P0 (schemaVersion: 1) shapes kept strictly for deterministic v1 -> v2 migration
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

export type GameCommand =
  | { type: 'START_GATHERING'; nodeId: NodeId; actionId: string }
  | { type: 'START_CRAFT'; recipeId: RecipeId; actionId: string }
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
  | { type: 'CLAIM_PENDING_LOOT'; entryId?: string }
  | { type: 'DISCARD_PENDING_LOOT' }
  | { type: 'TICK'; deltaMs: number }
  // P0 command aliases (Plan Decision A9)
  | { type: 'START_MINING'; actionId: string }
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
  | { type: 'SYSTEM_NOTE'; message: string; timestampMs: number };

export type TransactionResult =
  | { ok: true; nextState: GameState; events: DomainEvent[] }
  | { ok: false; reason: string };
