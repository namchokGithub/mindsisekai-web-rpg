export interface CharacterState {
  name: string;
  originId: string;
  level: number;
  exp: number;
}

export interface MiningSkillState {
  level: number;
  exp: number;
}

export interface SkillsState {
  mining: MiningSkillState;
}

export interface InventorySlot {
  itemId: string;
  quantity: number;
}

export interface InventoryState {
  slots: Array<InventorySlot | null>;
}

export interface MiningNodeState {
  nodeId: string;
  charges: number;
  respawnRemainingMs: number;
}

export type ActivityStatus = 'idle' | 'running' | 'paused';

export type StopReason =
  | 'completed'
  | 'user_stopped'
  | 'inventory_full'
  | 'node_depleted'
  | 'lifecycle_paused';

export interface ActivitySessionState {
  status: ActivityStatus;
  actionId: string | null;
  elapsedMs: number;
  lastStopReason: StopReason | null;
}

export interface GameState {
  schemaVersion: 1;
  saveId: string;
  revision: number;
  createdAtMs: number;
  lastUpdatedAtMs: number;
  character: CharacterState;
  skills: SkillsState;
  inventory: InventoryState;
  miningNode: MiningNodeState;
  activity: ActivitySessionState;
  completedActionIds: string[];
}

export interface SaveEnvelope {
  schemaVersion: 1;
  saveId: string;
  revision: number;
  savedAtMs: number;
  state: GameState;
}

export type GameCommand =
  | { type: 'START_MINING'; actionId: string }
  | { type: 'PAUSE_MINING'; reason?: 'user' | 'lifecycle' }
  | { type: 'RESUME_MINING' }
  | { type: 'STOP_MINING' }
  | { type: 'DISCARD_ITEM'; slotIndex: number; quantity: number }
  | { type: 'TICK'; deltaMs: number };

export type DomainEvent =
  | { type: 'MINING_STARTED'; actionId: string; timestampMs: number }
  | { type: 'MINING_PAUSED'; actionId: string; reason: 'user' | 'lifecycle'; timestampMs: number }
  | { type: 'MINING_RESUMED'; actionId: string; timestampMs: number }
  | { type: 'MINING_STOPPED'; actionId: string | null; reason: StopReason; timestampMs: number }
  | {
      type: 'MINING_COMPLETED';
      actionId: string;
      itemId: string;
      quantity: number;
      characterExp: number;
      miningExp: number;
      remainingCharges: number;
      timestampMs: number;
    }
  | { type: 'LEVEL_UP'; track: 'character' | 'mining'; newLevel: number; timestampMs: number }
  | {
      type: 'ITEM_DISCARDED';
      slotIndex: number;
      itemId: string;
      quantity: number;
      timestampMs: number;
    }
  | { type: 'NODE_RESPAWNED'; nodeId: string; charges: number; timestampMs: number }
  | { type: 'SYSTEM_NOTE'; message: string; timestampMs: number };

export type TransactionResult =
  | { ok: true; nextState: GameState; events: DomainEvent[] }
  | { ok: false; reason: string };
