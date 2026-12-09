import { useEffect, useRef, useState } from 'react';
import { CONTENT } from '../../core/content';
import type { DomainEvent } from '../../core/types';
import { reasonText, seconds, skillText, targetText } from '../labels';
import { PixelIcon } from '../pixel/PixelIcon';

interface EventLogPanelProps {
  events: DomainEvent[];
}

function formatEvent(event: DomainEvent): string {
  switch (event.type) {
    case 'ACTIVITY_STARTED':
      return `Started ${targetText(event.kind, event.targetId)}`;
    case 'ACTIVITY_PAUSED':
      return `Paused (${reasonText(event.reason)})`;
    case 'ACTIVITY_RESUMED':
      return 'Resumed activity';
    case 'ACTIVITY_STOPPED':
      return `Stopped: ${reasonText(event.reason)}`;
    case 'ACTIVITY_COMPLETED': {
      const gained = event.itemsGained
        .map((i) => `+${i.quantity} ${CONTENT.items[i.itemId]?.name ?? i.itemId}`)
        .join(', ');
      return `Completed ${targetText(event.kind, event.targetId)}: ${gained}, +${event.characterExp} Char EXP, +${event.skillExp} ${skillText(event.skill)} EXP`;
    }
    case 'LEVEL_UP':
      return `${skillText(event.track)} reached Level ${event.newLevel}!`;
    case 'ITEM_DISCARDED':
      return `Discarded ${event.quantity}x ${CONTENT.items[event.itemId]?.name ?? event.itemId} from slot ${event.slotIndex + 1}`;
    case 'ITEM_USED':
      return `Used ${CONTENT.items[event.itemId]?.name ?? event.itemId} (+${event.healedAmount} HP)`;
    case 'ITEM_ENHANCED':
      return `Enhanced ${event.instanceId} to +${event.newLevel}`;
    case 'CLASS_SELECTED':
      return `Selected class ${CONTENT.classes[event.classId]?.name ?? event.classId}`;
    case 'SKILL_NODE_ALLOCATED':
      return `Allocated skill node ${CONTENT.skillTree[event.nodeId]?.name ?? event.nodeId}`;
    case 'SKILL_TREE_RESPECED':
      return `Respeced Skill Tree (refunded ${event.refundedPoints} pt)`;
    case 'PLOT_PLANTED':
      return `Planted ${event.cropId} in plot ${event.plotId + 1}`;
    case 'PLOT_READY':
      return `Plot ${event.plotId + 1} (${event.cropId}) is ready to harvest`;
    case 'STORAGE_TRANSFERRED':
      return `${event.direction === 'deposit' ? 'Stored' : 'Withdrew'} ${event.quantity}x ${CONTENT.items[event.itemId]?.name ?? event.itemId}`;
    case 'FORGE_UPGRADED':
      return `Upgraded Forge to Lv ${event.newLevel}`;
    case 'BAG_UPGRADED':
      return `Upgraded Bag to ${event.newSlotCount} slots (-${event.goldSpent}g)`;
    case 'AREA_SELECTED':
      return `Traveled to ${CONTENT.areas[event.areaId]?.name ?? event.areaId}`;
    case 'MERCHANT_TRADE':
      return `${event.direction === 'buy' ? 'Bought' : 'Sold'} ${event.quantity}x ${CONTENT.items[event.itemId]?.name ?? event.itemId} (${event.goldDelta >= 0 ? '+' : ''}${event.goldDelta}g)`;
    case 'DUNGEON_STARTED':
      return `Entered dungeon ${CONTENT.dungeons[event.dungeonId]?.name ?? event.dungeonId}`;
    case 'DUNGEON_STAGE_ADVANCED':
      return `Advanced to dungeon stage ${event.stageIndex + 1}`;
    case 'DUNGEON_COMPLETED':
      return `Completed dungeon ${CONTENT.dungeons[event.dungeonId]?.name ?? event.dungeonId}!`;
    case 'DUNGEON_ABANDONED':
      return `Abandoned dungeon ${CONTENT.dungeons[event.dungeonId]?.name ?? event.dungeonId}`;
    case 'BOSS_TELEGRAPH':
      return `Boss telegraphed ${event.skillId} (${seconds(event.durationMs)})!`;
    case 'QUEST_CLAIMED':
      return `Claimed quest ${CONTENT.quests[event.questId]?.title ?? event.questId} (+${event.goldGained}g, +${event.charExpGained} Char EXP)`;
    case 'ACHIEVEMENT_UNLOCKED':
      return `Achievement unlocked: ${CONTENT.achievements[event.achievementId]?.title ?? event.achievementId}!`;
    case 'REBIRTH_COMPLETED':
      return `Reborn into ${event.newLifeId} (Rebirth #${event.rebirthCount}, +${(event.legacyBonus * 100).toFixed(1)}% Gathering Speed Legacy)`;
    case 'NODE_RESPAWNED':
      return `${CONTENT.nodes[event.nodeId]?.name ?? event.nodeId} respawned (${event.charges} charges)`;
    case 'ITEM_EQUIPPED':
      return `Equipped ${event.instanceId} to ${event.equipSlot}`;
    case 'ITEM_UNEQUIPPED':
      return `Unequipped ${event.instanceId} from ${event.equipSlot}`;
    case 'ENCOUNTER_STARTED':
      return `Encounter started vs ${CONTENT.enemies[event.enemyId]?.name ?? event.enemyId}`;
    case 'COMBAT_ACTION_RESOLVED':
      return `${event.actor} used ${event.skillId} (${event.damage} dmg, target HP ${event.targetHpAfter})`;
    case 'STATUS_CHANGED':
      return `Status ${event.status} ${event.active ? 'applied' : 'expired'}`;
    case 'ENCOUNTER_ENDED':
      return `Encounter ended (${event.outcome})`;
    case 'PENDING_LOOT_CLAIMED':
      return `Claimed ${event.entryIds.length} pending loot entry(s)`;
    case 'PENDING_LOOT_DISCARDED':
      return `Discarded ${event.entryIds.length} pending loot entry(s)`;
    case 'QUEUE_UPDATED':
      return `Queue: ${event.length} queued${event.blockedReason ? ` · paused: ${reasonText(event.blockedReason)}` : ''}`;
    case 'AUTO_COMBAT_STOPPED':
      return `Auto combat stopped (${reasonText(event.reason)})`;
    case 'SYSTEM_NOTE':
      return event.message;
  }
}

function toneOf(event: DomainEvent): 'loot' | 'level' | 'combat' | 'system' | 'default' {
  switch (event.type) {
    case 'ACTIVITY_COMPLETED':
    case 'PENDING_LOOT_CLAIMED':
    case 'QUEST_CLAIMED':
    case 'MERCHANT_TRADE':
      return 'loot';
    case 'LEVEL_UP':
    case 'ACHIEVEMENT_UNLOCKED':
    case 'REBIRTH_COMPLETED':
    case 'DUNGEON_COMPLETED':
      return 'level';
    case 'ENCOUNTER_STARTED':
    case 'ENCOUNTER_ENDED':
    case 'COMBAT_ACTION_RESOLVED':
    case 'BOSS_TELEGRAPH':
    case 'STATUS_CHANGED':
      return 'combat';
    case 'SYSTEM_NOTE':
    case 'QUEUE_UPDATED':
      return 'system';
    default:
      return 'default';
  }
}

/** "Queued Basic Attack (1500 ms)" notes duplicate the resolved hits that follow; keep them out of the log. */
function isNoise(event: DomainEvent): boolean {
  return event.type === 'SYSTEM_NOTE' && event.message.startsWith('Queued ');
}

export function EventLogPanel({ events: allEvents }: EventLogPanelProps) {
  const [open, setOpen] = useState(false);
  const seenRef = useRef<WeakSet<DomainEvent>>(new WeakSet());
  const events = allEvents.filter((event) => !isNoise(event));

  if (open) {
    for (const event of events) {
      seenRef.current.add(event);
    }
  }
  const unreadCount = open ? 0 : events.filter((event) => !seenRef.current.has(event)).length;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <div className="event-log-floating">
      {open && (
        <section
          id="event-log-popover"
          className="card event-log-popover"
          aria-label="Event Log"
        >
          <div className="row-between event-log-header">
            <h2 className="event-log-title">
              <PixelIcon name="paper" scale={1} /> Event Log
            </h2>
            <button
              type="button"
              className="btn-sm btn-ghost"
              aria-label="Close Event Log"
              onClick={() => setOpen(false)}
            >
              Close
            </button>
          </div>
          {events.length === 0 ? (
            <p className="meta">No events yet.</p>
          ) : (
            <ul className="event-log">
              {events.map((event, idx) => (
                <li key={`${event.timestampMs}-${idx}`} data-tone={toneOf(event)}>
                  {formatEvent(event)}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <button
        type="button"
        className={`event-log-fab${open ? ' btn-primary' : ''}`}
        aria-label={open ? 'Close Event Log' : 'Open Event Log'}
        aria-expanded={open}
        aria-controls="event-log-popover"
        title="Event Log"
        onClick={() => setOpen((prev) => !prev)}
      >
        <PixelIcon name="paper" scale={2} />
        {!open && unreadCount > 0 && (
          <span className="event-log-badge num">{unreadCount}</span>
        )}
      </button>
    </div>
  );
}
