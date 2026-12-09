import {
  CONTENT,
  type AchievementId,
  type EnemyId,
  type ItemId,
} from '../../core/content';
import type { GameState } from '../../core/types';
import { enemyIcon, itemIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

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
  const collected = new Set(state.records.collection);

  return (
    <section className="card">
      <h2>Journal &amp; Records</h2>

      <h3 style={{ marginTop: 'var(--space-3)' }}>Bestiary</h3>
      <div className="list">
        {ENEMY_IDS.map((enemyId) => {
          const def = CONTENT.enemies[enemyId];
          const rec = state.records.bestiary[enemyId] ?? { discovered: false, defeated: 0 };
          return (
            <div key={enemyId} className="row has-icon">
              <span className={rec.discovered ? undefined : 'silhouette'}>
                <PixelIcon name={enemyIcon(enemyId) ?? 'green_slime'} scale={2} />
              </span>
              <div>
                <div className="row-title">{rec.discovered ? def.name : '???'}</div>
                <div className="row-sub">
                  {rec.discovered ? (
                    <span className="chip">Defeated {rec.defeated}</span>
                  ) : (
                    <span>Not met yet</span>
                  )}
                </div>
              </div>
              <span />
            </div>
          );
        })}
      </div>

      <h3 style={{ marginTop: 'var(--space-4)' }}>
        Collection{' '}
        <span className="num meta">
          {state.records.collection.length} / {allItems.length}
        </span>
      </h3>
      <div className="collection-grid">
        {allItems.map((itemId) => {
          const have = collected.has(itemId);
          const icon = itemIcon(itemId);
          return (
            <div
              key={itemId}
              className={`collection-cell${have ? '' : ' silhouette'}`}
              title={have ? CONTENT.items[itemId].name : 'Not collected yet'}
            >
              {icon && <PixelIcon name={icon} scale={2} />}
              <span className="meta">{have ? CONTENT.items[itemId].name : '???'}</span>
            </div>
          );
        })}
      </div>

      <h3 style={{ marginTop: 'var(--space-4)' }}>
        Achievements{' '}
        <span className="num meta">
          {state.records.achievements.length} / {ACHIEVEMENT_IDS.length}
        </span>
      </h3>
      <div className="list">
        {ACHIEVEMENT_IDS.map((achId) => {
          const def = CONTENT.achievements[achId];
          const unlocked = state.records.achievements.includes(achId);
          return (
            <div key={achId} className="row has-icon" data-active={unlocked}>
              <span className={unlocked ? undefined : 'silhouette'}>
                <PixelIcon name="star" scale={2} />
              </span>
              <div>
                <div className="row-title">{def.title}</div>
                <div className="meta">{def.description}</div>
              </div>
              <span className={unlocked ? 'chip chip-gold' : 'chip'}>{unlocked ? 'Unlocked' : 'Locked'}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
