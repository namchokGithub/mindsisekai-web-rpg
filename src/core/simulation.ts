import { isWaitingForRespawn, tickActivity } from './activity';
import { tickCombat } from './combat';
import { tickWorldTimeAndPlots } from './farming';
import { tickNodeRespawns } from './gathering';
import { completeCraft } from './production';
import { tryStartQueueHead } from './queue';
import type { DomainEvent, GameState } from './types';

export interface AdvanceSimulationOptions {
  offline?: boolean;
  allowAutoCombat?: boolean;
}

function nextNodeRespawnMs(state: GameState): number {
  let minMs = Number.POSITIVE_INFINITY;
  for (const node of Object.values(state.nodes)) {
    if (node.charges === 0 && node.respawnRemainingMs > 0) {
      minMs = Math.min(minMs, node.respawnRemainingMs);
    }
  }
  return minMs;
}

export function advanceSimulation(
  draft: GameState,
  deltaMs: number,
  nowMs: number,
  options?: AdvanceSimulationOptions
): DomainEvent[] {
  const events: DomainEvent[] = [];
  const offline = options?.offline ?? false;
  const allowAutoCombat = options?.allowAutoCombat ?? true;

  // 0. Try starting queue head BEFORE advancing respawns so depleted-node blocking matches online ticks
  if (draft.activity.status === 'idle' && draft.encounter === null) {
    events.push(...tryStartQueueHead(draft, nowMs, { offline }));
  }

  let remaining = deltaMs;
  while (remaining > 0) {
    const respawnStep = nextNodeRespawnMs(draft);
    // Read before this step's respawns: a gather waiting on its node earns nothing until the respawn boundary (D6).
    const waiting = isWaitingForRespawn(draft);
    const activityStep =
      draft.activity.status === 'running' && draft.activity.actionId !== null && !waiting
        ? Math.max(0, draft.activity.durationMs - draft.activity.elapsedMs)
        : Number.POSITIVE_INFINITY;

    const step = Math.min(remaining, respawnStep, activityStep);
    if (!Number.isFinite(step) || step <= 0) {
      // Edge safety: if activityStep === 0, complete it without stalling
      if (activityStep === 0 && draft.activity.status === 'running') {
        events.push(...tickActivity(draft, 0, nowMs, completeCraft));
        events.push(...tryStartQueueHead(draft, nowMs, { offline }));
        continue;
      }
      break;
    }

    // 1. World time, autonomous farm plots, and node respawns for this boundary step
    events.push(...tickWorldTimeAndPlots(draft, step, nowMs));
    events.push(...tickNodeRespawns(draft, step, nowMs));

    // 2. Encounter / cooldowns (offline combat is never simulated)
    if (!offline) {
      events.push(...tickCombat(draft, step, nowMs, { allowAutoCombat }));
    }

    // 3. Activity progression for this exact boundary step
    if (!waiting) {
      events.push(...tickActivity(draft, step, nowMs, completeCraft));
    }

    // 4. Start next queued entry at safe boundary if now idle
    if (draft.activity.status === 'idle' && draft.encounter === null) {
      events.push(...tryStartQueueHead(draft, nowMs, { offline }));
    }

    remaining -= step;
  }

  return events;
}
