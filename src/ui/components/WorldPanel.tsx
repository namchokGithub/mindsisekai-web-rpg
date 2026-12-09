import {
  CONTENT,
  type AreaId,
  type DungeonId,
  type QuestId,
} from '../../core/content';
import type { GameState } from '../../core/types';
import { isAreaUnlocked } from '../../core/world';
import { itemText } from '../labels';
import { areaIcon, enemyIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface WorldPanelProps {
  state: GameState;
  disabled?: boolean;
  onSelectArea: (areaId: AreaId) => void;
  onStartDungeon: (dungeonId: DungeonId) => void;
  onContinueDungeon: () => void;
  onAbandonDungeon: () => void;
  onClaimQuest: (questId: QuestId) => void;
}

const AREA_IDS: readonly AreaId[] = [
  'starting_home',
  'whispering_forest',
  'iron_cavern',
  'ancient_ruins',
];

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
  onStartDungeon,
  onContinueDungeon,
  onAbandonDungeon,
  onClaimQuest,
}: WorldPanelProps) {
  const isBusy =
    state.activity.status !== 'idle' || state.encounter !== null || state.dungeon !== null;
  const dungeon = state.dungeon;
  const ruinsDef = CONTENT.dungeons.ruins_dungeon;
  const dungeonBlock =
    state.character.level < ruinsDef.minCharacterLevel
      ? `Requires character Lv ${ruinsDef.minCharacterLevel}`
      : state.world.currentAreaId !== ruinsDef.areaId
        ? `Travel to ${CONTENT.areas[ruinsDef.areaId].name} first`
        : state.pendingLoot !== null
          ? 'Claim pending loot first'
          : isBusy
            ? 'Finish your current activity first'
            : null;

  return (
    <section className="card">
      <h2>World &amp; Quests</h2>

      <h3 style={{ marginTop: 'var(--space-3)' }}>Areas</h3>
      <div className="list">
        {AREA_IDS.map((areaId) => {
          const area = CONTENT.areas[areaId];
          const unlocked = isAreaUnlocked(state, areaId);
          const isCurrent = state.world.currentAreaId === areaId;
          return (
            <div key={areaId} className="row has-icon" data-active={isCurrent}>
              <PixelIcon name={areaIcon(areaId) ?? 'globe'} scale={2} />
              <div>
                <div className="row-title">{area.name}</div>
                <div className="row-sub">
                  <span className={`chip${unlocked ? '' : ' chip-missing'}`}>
                    Lv {area.minCharacterLevel}+
                  </span>
                  {isCurrent && <span className="chip chip-active">You are here</span>}
                </div>
              </div>
              <div className="row-actions">
                <button
                  type="button"
                  className={isCurrent || !unlocked ? '' : 'btn-primary'}
                  disabled={disabled || isBusy || !unlocked || isCurrent}
                  onClick={() => onSelectArea(areaId)}
                >
                  {isCurrent ? 'Current' : unlocked ? 'Travel' : 'Locked'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <h3 style={{ marginTop: 'var(--space-4)' }}>Dungeon — {ruinsDef.name}</h3>
      <div className="row-sub">
        {ruinsDef.stages.map((id, index) => (
          <span key={id} className="chip">
            <PixelIcon name={enemyIcon(id) ?? 'green_slime'} scale={1} />
            {index + 1}. {CONTENT.enemies[id].name}
          </span>
        ))}
      </div>
      {!dungeon ? (
        <>
          <div className="button-row">
            <button
              type="button"
              className="btn-primary"
              disabled={disabled || dungeonBlock !== null}
              onClick={() => onStartDungeon('ruins_dungeon')}
            >
              Enter {ruinsDef.name}
            </button>
          </div>
          {dungeonBlock && <p className="reason">{dungeonBlock}</p>}
        </>
      ) : (
        <div className="subcard">
          <div className="row-title">
            Stage {dungeon.stageIndex + 1} / {ruinsDef.stages.length}
          </div>
          <p className="meta" style={{ margin: '4px 0 0' }}>
            {dungeon.awaitingContinue ? 'Stage cleared — ready for the next one.' : 'In combat.'}
          </p>
          <div className="button-row">
            {dungeon.awaitingContinue && (
              <button
                type="button"
                className="btn-primary"
                disabled={disabled || state.pendingLoot !== null}
                onClick={onContinueDungeon}
              >
                Continue to Stage {dungeon.stageIndex + 2}
              </button>
            )}
            <button type="button" className="btn-danger" disabled={disabled} onClick={onAbandonDungeon}>
              Abandon Dungeon
            </button>
          </div>
        </div>
      )}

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
