import {
  CONTENT,
  type AchievementId,
  type EnemyId,
  type ItemId,
} from '../../core/content';
import type { GameState } from '../../core/types';

interface JournalPanelProps {
  state: GameState;
}

const ENEMY_IDS: readonly EnemyId[] = ['green_slime', 'cave_beetle', 'ancient_guardian'];
const ACHIEVEMENT_IDS: readonly AchievementId[] = [
  'first_gather',
  'first_craft',
  'first_victory',
  'first_boss_clear',
];

export function JournalPanel({ state }: JournalPanelProps) {
  const allItems = Object.keys(CONTENT.items) as ItemId[];

  return (
    <section className="card">
      <h2>Journal &amp; Records</h2>

      <div className="subcard">
        <h3>Bestiary</h3>
        {ENEMY_IDS.map((enemyId) => {
          const def = CONTENT.enemies[enemyId];
          const rec = state.records.bestiary[enemyId] ?? { discovered: false, defeated: 0 };
          return (
            <div key={enemyId} className="row-between" style={{ marginTop: 4 }}>
              <strong>{rec.discovered ? def.name : '???'}</strong>
              <span className="meta">
                {rec.discovered ? `Defeated: ${rec.defeated}` : 'Undiscovered'}
              </span>
            </div>
          );
        })}
      </div>

      <div className="subcard">
        <h3>
          Collection ({state.records.collection.length} / {allItems.length})
        </h3>
        <p className="meta">
          {state.records.collection.length === 0
            ? 'No items collected yet.'
            : state.records.collection.map((id) => CONTENT.items[id].name).join(', ')}
        </p>
      </div>

      <div className="subcard">
        <h3>
          Achievements ({state.records.achievements.length} / {ACHIEVEMENT_IDS.length})
        </h3>
        {ACHIEVEMENT_IDS.map((achId) => {
          const def = CONTENT.achievements[achId];
          const unlocked = state.records.achievements.includes(achId);
          return (
            <div key={achId} className="row-between" style={{ marginTop: 4 }}>
              <div>
                <strong>{def.title}</strong> — <span className="meta">{def.description}</span>
              </div>
              <span className="meta">{unlocked ? 'UNLOCKED' : 'Locked'}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
