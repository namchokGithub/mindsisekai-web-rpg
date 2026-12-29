import { CONTENT, RULES, type NodeId, type QuestId } from '../../core/content';
import { currentStats } from '../../core/equipment';
import { CHARACTER_THRESHOLDS, getLevelThreshold } from '../../core/progression';
import { previewRebirth } from '../../core/rebirth';
import { getSkillPoints } from '../../core/skill-tree';
import type { GameState } from '../../core/types';
import { useSinceCommit } from '../hooks/useSinceCommit';
import { itemText, lifeText, liveSeconds, targetText } from '../labels';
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
  onClick: () => void;
}

/** "Next steps" — the few things worth doing now, each with a shortcut. */
function buildHints(state: GameState, { onNavigate, onOpenDock, onUseItem }: DashboardProps): Hint[] {
  const hints: Hint[] = [];
  const { maxHp } = currentStats(state);
  const { currentHp } = state.character;
  // HP never regenerates by itself, and food and potions only work between fights.
  if (state.encounter === null && currentHp / maxHp < RULES.autoCombatGuardHpRatio) {
    const slotIndex = state.inventory.slots.findIndex(
      (s) => s?.kind === 'stack' && CONTENT.items[s.itemId]?.kind === 'consumable'
    );
    const slot = state.inventory.slots[slotIndex];
    hints.push(
      slot?.kind === 'stack'
        ? { key: 'hp', text: `Low HP: ${currentHp} / ${maxHp}.`, action: `Use ${itemText(slot.itemId)}`, onClick: () => onUseItem(slotIndex) }
        : { key: 'hp', text: `Low HP: ${currentHp} / ${maxHp}. Cook food to recover.`, action: 'Cooking', onClick: () => onNavigate('cooking') }
    );
  }
  const points = getSkillPoints(state).available;
  if (state.character.classId === 'unclassified') {
    hints.push({ key: 'class', text: 'Choose a class to shape your build.', action: 'Talents', onClick: () => onNavigate('talents') });
  }
  if (points > 0) {
    hints.push({
      key: 'talents',
      text: `${points} unspent talent point${points > 1 ? 's' : ''}.`,
      action: 'Spend',
      onClick: () => onNavigate('talents'),
    });
  }
  const ready = QUEST_IDS.filter((id) => state.quests[id].status === 'ready');
  if (ready.length > 0) {
    hints.push({
      key: 'quests',
      text: `${ready.length} quest reward${ready.length > 1 ? 's' : ''} ready to claim.`,
      action: 'Claim below',
      onClick: () => document.getElementById('dash-quests')?.scrollIntoView({ behavior: 'smooth' }),
    });
  }
  const slots = state.inventory.slots;
  const free = slots.filter((s) => s === null).length;
  if (free <= 1) {
    hints.push({
      key: 'bag',
      text: free === 0 ? 'Your bag is full — gathering will stop.' : 'Only 1 bag slot left.',
      action: 'Open Bag',
      onClick: () => onOpenDock('bag'),
    });
  }
  const readyPlots = state.home.plots.filter((p) => p.status === 'ready').length;
  if (readyPlots > 0) {
    hints.push({ key: 'farm', text: `${readyPlots} crop${readyPlots > 1 ? 's' : ''} ready to harvest.`, action: 'Farming', onClick: () => onNavigate('farming') });
  }
  if (previewRebirth(state).eligible) {
    hints.push({ key: 'rebirth', text: 'Rebirth is available for a permanent Legacy bonus.', action: 'Rebirth', onClick: () => onNavigate('rebirth') });
  }
  if (state.activity.status === 'idle' && state.encounter === null && state.queue.entries.length === 0) {
    hints.push({ key: 'idle', text: 'Nothing running. Start a skill or queue a few actions.', action: 'Mining', onClick: () => onNavigate('mining') });
  }
  return hints;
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
      <section className="card dash-character">
        <div className="card-head">
          <h2>{character.name}</h2>
          <span className="chip">{CONTENT.origins[character.originId]?.name ?? character.originId}</span>
          <span className="chip">{CONTENT.classes[character.classId]?.name ?? character.classId}</span>
          <span className="chip chip-gold">{lifeText(state.rebirth.lifeId)}</span>
        </div>
        <div className="dash-stat">
          <span className="meta num">
            Lv {character.level} · {threshold ? `${character.exp} / ${threshold} EXP` : 'Max level'}
          </span>
          <Bar value={threshold ? character.exp : 1} max={threshold ?? 1} tone="exp" label="Character EXP" />
        </div>
        <div className="dash-stat">
          <span className="meta num">
            HP {character.currentHp} / {stats.maxHp}
          </span>
          <Bar value={character.currentHp} max={stats.maxHp} tone="hp" label="Health" />
        </div>
        <div className="row-sub">
          <span className="chip num">ATK {stats.attack}</span>
          <span className="chip num">ARM {stats.armor}</span>
          <span className="chip chip-gold num">
            <PixelIcon name="coin" scale={1} />
            {state.wallet.gold}
          </span>
        </div>
      </section>

      <section className="card dash-hints">
        <h2>Next steps</h2>
        {hints.length === 0 ? (
          <p className="meta" style={{ margin: 0 }}>All caught up.</p>
        ) : (
          <ul className="dash-list">
            {hints.map((h) => (
              <li key={h.key}>
                <span>{h.text}</span>
                <button type="button" className="btn-sm" disabled={h.key === 'hp' && disabled} onClick={h.onClick}>
                  {h.action}
                </button>
              </li>
            ))}
          </ul>
        )}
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
                <button type="button" className="btn-sm" onClick={() => onNavigate(def.skill)}>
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
              <button type="button" className="btn-sm" onClick={() => onNavigate('farming')}>
                Go
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Queue</h2>
          <span className="chip num">
            {queue.length} / {RULES.queueMaxEntries}
          </span>
        </div>
        {queue.length === 0 ? (
          <p className="meta" style={{ margin: 0 }}>Empty. Use “+ Queue” on a skill card.</p>
        ) : (
          <ol className="dash-list dash-queue">
            {queue.map((entry) => (
              <li key={entry.entryId}>
                <span className="dash-grow">{targetText(entry.kind, entry.targetId)}</span>
                {entry.repeat === 'repeat_until_stop' && <span className="chip">Repeat</span>}
              </li>
            ))}
          </ol>
        )}
        <div className="button-row">
          <button type="button" className="btn-sm" onClick={() => onOpenDock('queue')}>
            Manage queue
          </button>
        </div>
      </section>

      <section className="card dash-quests" id="dash-quests">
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
                  <span className={prog.status === 'ready' ? 'chip chip-ok' : 'chip'}>
                    {prog.status === 'ready' ? 'Ready' : 'In progress'}
                  </span>
                )}
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  disabled={disabled || prog.status !== 'ready'}
                  onClick={() => onClaimQuest(questId)}
                >
                  Claim
                </button>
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
