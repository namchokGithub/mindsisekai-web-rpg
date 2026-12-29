import { CONTENT, RULES, type NodeId, type QuestId } from '../../core/content';
import { currentStats } from '../../core/equipment';
import { CHARACTER_THRESHOLDS, getLevelThreshold } from '../../core/progression';
import { previewRebirth } from '../../core/rebirth';
import { getSkillPoints } from '../../core/skill-tree';
import type { GameState } from '../../core/types';
import { useSinceCommit } from '../hooks/useSinceCommit';
import { itemText, liveSeconds, targetText } from '../labels';
import type { PageId } from '../nav';
import { nodeIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';
import type { DockTab } from './RightDock';
import { Bar } from './Bar';

interface DashboardProps {
  state: GameState;
  disabled?: boolean;
  onNavigate: (page: PageId) => void;
  onOpenDock: (tab: DockTab) => void;
  onClaimQuest: (questId: QuestId) => void;
  onUseItem: (slotIndex: number) => void;
}

const NODE_IDS = Object.keys(CONTENT.nodes) as NodeId[];
const QUEST_IDS = Object.keys(CONTENT.quests) as QuestId[];

interface Hint {
  key: string;
  text: string;
  action: string;
  disabled?: boolean;
  onClick: () => void;
}

const MAX_HINTS = 3;

/** "Next steps": what blocks or pays off now, most urgent first, each with its action. */
function buildHints(
  state: GameState,
  { disabled = false, onNavigate, onOpenDock, onUseItem, onClaimQuest }: DashboardProps
): Hint[] {
  const hints: Hint[] = [];
  const { maxHp } = currentStats(state);
  const { currentHp } = state.character;
  const { slots } = state.inventory;
  // HP never regenerates by itself, and food and potions only work between fights.
  if (state.encounter === null && currentHp / maxHp < RULES.autoCombatGuardHpRatio) {
    const slotIndex = slots.findIndex((s) => s?.kind === 'stack' && CONTENT.items[s.itemId]?.kind === 'consumable');
    const slot = slots[slotIndex];
    hints.push(
      slot?.kind === 'stack'
        ? { key: 'hp', text: `Low HP: ${currentHp} / ${maxHp}.`, action: `Use ${itemText(slot.itemId)}`, disabled, onClick: () => onUseItem(slotIndex) }
        : { key: 'hp', text: `Low HP: ${currentHp} / ${maxHp}. Cook food to recover.`, action: 'Cooking', onClick: () => onNavigate('cooking') }
    );
  }
  const free = slots.filter((s) => s === null).length;
  if (free === 0) {
    hints.push({ key: 'bag', text: 'Your bag is full. Gathering will stop.', action: 'Open Bag', onClick: () => onOpenDock('bag') });
  }
  for (const questId of QUEST_IDS.filter((id) => state.quests[id].status === 'ready')) {
    const def = CONTENT.quests[questId];
    hints.push({
      key: questId,
      text: `${def.title} is done.`,
      action: `Claim ${def.rewardGold} gold`,
      disabled,
      onClick: () => onClaimQuest(questId),
    });
  }
  const readyPlots = state.home.plots.filter((p) => p.status === 'ready').length;
  if (readyPlots > 0) {
    hints.push({ key: 'farm', text: `${readyPlots} crop${readyPlots > 1 ? 's' : ''} ready to harvest.`, action: 'Farming', onClick: () => onNavigate('farming') });
  }
  if (state.character.classId === 'unclassified' && state.character.level >= CONTENT.classes.warrior.minCharacterLevel) {
    hints.push({ key: 'class', text: 'Choose a class to shape your build.', action: 'Talents', onClick: () => onNavigate('talents') });
  }
  const points = getSkillPoints(state).available;
  if (points > 0) {
    hints.push({
      key: 'talents',
      text: `${points} unspent talent point${points > 1 ? 's' : ''}.`,
      action: 'Spend',
      onClick: () => onNavigate('talents'),
    });
  }
  if (previewRebirth(state).eligible) {
    hints.push({ key: 'rebirth', text: 'Rebirth is available for a permanent Legacy bonus.', action: 'Rebirth', onClick: () => onNavigate('rebirth') });
  }
  if (free === 1) {
    hints.push({ key: 'bag', text: 'Only 1 bag slot left.', action: 'Open Bag', onClick: () => onOpenDock('bag') });
  }
  if (state.activity.status === 'idle' && state.encounter === null && state.queue.entries.length === 0) {
    hints.push({ key: 'idle', text: 'Nothing running. Start a skill or queue a few actions.', action: 'Mining', onClick: () => onNavigate('mining') });
  }
  return hints.slice(0, MAX_HINTS);
}

export function Dashboard(props: DashboardProps) {
  const { state, disabled = false, onNavigate, onOpenDock, onClaimQuest } = props;
  const stats = currentStats(state);
  const { character } = state;
  const threshold = getLevelThreshold(character.level, CHARACTER_THRESHOLDS);
  const respawning = NODE_IDS.some((id) => state.nodes[id].charges === 0);
  const growing = state.home.plots.some((p) => p.status === 'growing');
  const sinceCommit = useSinceCommit(state, respawning || growing);
  const hints = buildHints(state, props);
  const queue = state.queue.entries;

  return (
    <div className="dashboard">
      <section className="card dash-hints">
        <h2>Next steps</h2>
        {hints.length === 0 ? (
          <p className="meta" style={{ margin: 0 }}>All caught up.</p>
        ) : (
          <ul className="dash-list">
            {hints.map((h) => (
              <li key={h.key}>
                <span className="dash-grow">{h.text}</span>
                <button type="button" className="btn-sm" disabled={h.disabled} onClick={h.onClick}>
                  {h.action}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Name, level, HP and gold are in the HUD; this adds only what is not. */}
      <section className="card dash-build" aria-label="Build">
        <h2>{CONTENT.classes[character.classId]?.name ?? character.classId}</h2>
        <span className="chip">{CONTENT.origins[character.originId]?.name ?? character.originId}</span>
        <span className="chip num">ATK {stats.attack}</span>
        <span className="chip num">ARM {stats.armor}</span>
        <span className="num meta">{threshold ? `${character.exp} / ${threshold} EXP` : 'Max level'}</span>
      </section>

      <section className="card">
        <h2>Resources</h2>
        <ul className="dash-list">
          {NODE_IDS.map((nodeId) => {
            const def = CONTENT.nodes[nodeId];
            const node = state.nodes[nodeId];
            return (
              <li key={nodeId}>
                <PixelIcon name={nodeIcon(nodeId) ?? 'ore_vein'} scale={2} />
                <span className="dash-grow">{def.name}</span>
                <span className="num meta">
                  {node.charges === 0
                    ? `Respawns in ${liveSeconds(node.respawnRemainingMs - sinceCommit)}`
                    : `${node.charges} / ${def.maxCharges}`}
                </span>
                <button type="button" className="btn-sm" aria-label={`Go to ${def.name}`} onClick={() => onNavigate(def.skill)}>
                  Go
                </button>
              </li>
            );
          })}
          {state.home.plots.map((plot) => (
            <li key={`plot-${plot.plotId}`}>
              <PixelIcon name={plot.status === 'empty' ? 'wheat_seed' : 'wheat'} scale={2} />
              <span className="dash-grow">Plot {plot.plotId + 1}</span>
              <span className="num meta">
                {plot.status === 'growing'
                  ? `Ready in ${liveSeconds(plot.growthRemainingMs - sinceCommit)}`
                  : plot.status === 'ready'
                    ? 'Ready'
                    : 'Empty'}
              </span>
              <button type="button" className="btn-sm" aria-label={`Go to plot ${plot.plotId + 1}`} onClick={() => onNavigate('farming')}>
                Go
              </button>
            </li>
          ))}
        </ul>
      </section>

      {queue.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Queue</h2>
            <span className="chip num">
              {queue.length} / {RULES.queueMaxEntries}
            </span>
          </div>
          <ol className="dash-list dash-queue">
            {queue.map((entry) => (
              <li key={entry.entryId}>
                <span className="dash-grow">{targetText(entry.kind, entry.targetId)}</span>
                {entry.repeat === 'repeat_until_stop' && <span className="chip">Repeat</span>}
              </li>
            ))}
          </ol>
          <div className="button-row">
            <button type="button" className="btn-sm" onClick={() => onOpenDock('queue')}>
              Manage queue
            </button>
          </div>
        </section>
      )}

      <section className="card dash-quests">
        <h2>Quests</h2>
        <ul className="dash-list">
          {QUEST_IDS.filter((id) => state.quests[id].status !== 'claimed').map((questId) => {
            const def = CONTENT.quests[questId];
            const prog = state.quests[questId];
            return (
              <li key={questId}>
                <div className="dash-grow">
                  <div className="row-title">{def.title}</div>
                  <div className="meta">{def.description}</div>
                  {def.targetCount > 1 && (
                    <Bar value={Math.min(prog.progress, def.targetCount)} max={def.targetCount} tone="exp" label={`${def.title} progress`} />
                  )}
                </div>
                {def.targetCount > 1 ? (
                  <span className="num meta">
                    {Math.min(prog.progress, def.targetCount)} / {def.targetCount}
                  </span>
                ) : (
                  prog.status !== 'ready' && <span className="chip">In progress</span>
                )}
                {prog.status === 'ready' && (
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    aria-label={`Claim ${def.title}`}
                    disabled={disabled}
                    onClick={() => onClaimQuest(questId)}
                  >
                    Claim
                  </button>
                )}
              </li>
            );
          })}
          {QUEST_IDS.every((id) => state.quests[id].status === 'claimed') && (
            <li className="meta">All quests claimed.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
