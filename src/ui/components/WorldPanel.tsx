import {
  CONTENT,
  type AreaId,
  type QuestId,
} from '../../core/content';
import type { GameState } from '../../core/types';
import { isAreaUnlocked } from '../../core/world';
import { itemText } from '../labels';
import { artUrl } from '../art/art';
import { areaIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface WorldPanelProps {
  state: GameState;
  disabled?: boolean;
  onSelectArea: (areaId: AreaId) => void;
  onClaimQuest: (questId: QuestId) => void;
}

const AREA_IDS: readonly AreaId[] = [
  'starting_home',
  'whispering_forest',
  'iron_cavern',
  'ancient_ruins',
];

/** Stage scene of an area; the starting area uses the town background. */
function areaScene(areaId: AreaId): string {
  return areaId === 'starting_home' ? 'town' : areaId;
}

const QUEST_IDS: readonly QuestId[] = ['q_first_tools', 'q_first_harvest', 'q_first_victory'];

const QUEST_STATUS: Record<string, { text: string; chip: string }> = {
  active: { text: 'In progress', chip: 'chip' },
  ready: { text: 'Ready to claim', chip: 'chip chip-ok' },
  claimed: { text: 'Claimed', chip: 'chip chip-gold' },
};

export function WorldPanel({
  state,
  disabled = false,
  onSelectArea,
  onClaimQuest,
}: WorldPanelProps) {
  const isBusy =
    state.activity.status !== 'idle' || state.encounter !== null || state.dungeon !== null;
  return (
    <section className="card">
      <h2>World &amp; Quests</h2>

      <h3 style={{ marginTop: 'var(--space-3)' }}>Areas</h3>
      <div className="action-grid">
        {AREA_IDS.map((areaId) => {
          const area = CONTENT.areas[areaId];
          const unlocked = isAreaUnlocked(state, areaId);
          const isCurrent = state.world.currentAreaId === areaId;
          const bg = artUrl('backgrounds', areaScene(areaId));
          const titleId = `area-${areaId}`;
          return (
            <article key={areaId} className="action-card area-card" data-active={isCurrent} aria-labelledby={titleId}>
              <div
                className={`action-card-art area-card-art${bg ? '' : ' stage-fallback'}`}
                data-scene={areaScene(areaId)}
                style={bg ? { backgroundImage: `url(${bg})` } : undefined}
              >
                {!bg && <PixelIcon name={areaIcon(areaId) ?? 'globe'} scale={4} />}
              </div>
              <div className="action-card-head">
                <h3 className="action-card-title" id={titleId}>
                  {area.name}
                </h3>
                {isCurrent && <span className="chip chip-active">You are here</span>}
              </div>
              <div className="action-card-details">
                <span className={`chip${unlocked ? '' : ' chip-missing'}`}>Lv {area.minCharacterLevel}+</span>
                {area.enemies.map((id) => (
                  <span key={id} className="chip">
                    {CONTENT.enemies[id].name}
                  </span>
                ))}
              </div>
              <div className="action-card-actions">
                <button
                  type="button"
                  className={isCurrent || !unlocked ? '' : 'btn-primary'}
                  disabled={disabled || isBusy || !unlocked || isCurrent}
                  onClick={() => onSelectArea(areaId)}
                >
                  {isCurrent ? 'Current' : unlocked ? 'Travel' : 'Locked'}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <h3 style={{ marginTop: 'var(--space-4)' }}>Quests</h3>
      <div className="list">
        {QUEST_IDS.map((questId) => {
          const def = CONTENT.quests[questId];
          const prog = state.quests[questId];
          const status = QUEST_STATUS[prog.status] ?? { text: prog.status, chip: 'chip' };
          return (
            <div key={questId} className="row" data-active={prog.status === 'ready'}>
              <div>
                <div className="row-title">{def.title}</div>
                <div className="meta">
                  {def.npcName} · {def.description}
                </div>
                <div className="row-sub">
                  <span className={status.chip}>{status.text}</span>
                  <span className="chip chip-gold">
                    <PixelIcon name="coin" scale={1} />
                    {def.rewardGold}
                  </span>
                  <span className="chip">+{def.rewardCharExp} EXP</span>
                  {def.rewardItems.map((i) => (
                    <span key={i.itemId} className="chip">
                      {`${i.quantity}× ${itemText(i.itemId)}`}
                    </span>
                  ))}
                </div>
              </div>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={disabled || prog.status !== 'ready'}
                  onClick={() => onClaimQuest(questId)}
                >
                  {prog.status === 'claimed' ? 'Claimed' : 'Claim'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
