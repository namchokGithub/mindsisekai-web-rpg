import {
  CONTENT,
  type AreaId,
  type DungeonId,
  type QuestId,
} from '../../core/content';
import type { GameState } from '../../core/types';
import { isAreaUnlocked } from '../../core/world';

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
  const currentArea = CONTENT.areas[state.world.currentAreaId];
  const dungeon = state.dungeon;
  const ruinsDef = CONTENT.dungeons.ruins_dungeon;

  return (
    <section className="card">
      <h2>World &amp; Quests</h2>
      <p className="meta">
        Current Area: <strong>{currentArea.name}</strong> · Gold:{' '}
        <strong>{state.wallet.gold}g</strong>
      </p>

      <div className="subcard">
        <h3>Areas</h3>
        {AREA_IDS.map((areaId) => {
          const area = CONTENT.areas[areaId];
          const unlocked = isAreaUnlocked(state, areaId);
          const isCurrent = state.world.currentAreaId === areaId;
          return (
            <div key={areaId} className="row-between" style={{ marginTop: 6 }}>
              <div>
                <strong>{area.name}</strong>{' '}
                <span className="meta">(Req Lv {area.minCharacterLevel})</span>
              </div>
              <button
                type="button"
                className={isCurrent ? 'btn-primary' : ''}
                disabled={disabled || isBusy || !unlocked || isCurrent}
                onClick={() => onSelectArea(areaId)}
              >
                {isCurrent ? 'Current' : unlocked ? 'Travel' : 'Locked'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="subcard">
        <h3>Dungeon — {ruinsDef.name}</h3>
        <p className="meta">
          Stages: {ruinsDef.stages.map((id) => CONTENT.enemies[id].name).join(' → ')} · Req Lv{' '}
          {ruinsDef.minCharacterLevel} in {CONTENT.areas[ruinsDef.areaId].name}
        </p>
        {!dungeon ? (
          <div className="button-row">
            <button
              type="button"
              className="btn-primary"
              disabled={
                disabled ||
                isBusy ||
                state.pendingLoot !== null ||
                state.character.level < ruinsDef.minCharacterLevel ||
                state.world.currentAreaId !== ruinsDef.areaId
              }
              onClick={() => onStartDungeon('ruins_dungeon')}
            >
              Enter {ruinsDef.name}
            </button>
          </div>
        ) : (
          <div>
            <p className="meta">
              Active Run: Stage {dungeon.stageIndex + 1} / {ruinsDef.stages.length}
              {dungeon.awaitingContinue ? ' (Cleared — Ready for next stage)' : ' (In Combat)'}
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
              <button
                type="button"
                className="btn-danger"
                disabled={disabled}
                onClick={onAbandonDungeon}
              >
                Abandon Dungeon
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="subcard">
        <h3>Quests</h3>
        {QUEST_IDS.map((questId) => {
          const def = CONTENT.quests[questId];
          const prog = state.quests[questId];
          return (
            <div key={questId} className="subcard" style={{ marginTop: 6 }}>
              <div className="row-between">
                <strong>
                  {def.title} ({def.npcName})
                </strong>
                <span className="meta">{prog.status.toUpperCase()}</span>
              </div>
              <p className="meta">{def.description}</p>
              <div className="row-between">
                <span className="meta">
                  Reward: {def.rewardGold}g, +{def.rewardCharExp} Char EXP
                  {def.rewardItems.length > 0
                    ? `, ${def.rewardItems.map((i) => `${i.quantity}x ${CONTENT.items[i.itemId].name}`).join(', ')}`
                    : ''}
                </span>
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
