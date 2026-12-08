import { P0_DEFINITIONS } from '../../core/definitions';
import { getLevelThreshold } from '../../core/progression';
import type { GameState } from '../../core/types';

interface CharacterPanelProps {
  state: GameState;
}

function formatTrack(level: number, exp: number, thresholds: readonly number[]): string {
  const threshold = getLevelThreshold(level, thresholds);
  return threshold === null ? `Lv ${level} · MAX` : `Lv ${level} · ${exp} / ${threshold}`;
}

export function CharacterPanel({ state }: CharacterPanelProps) {
  return (
    <section className="card">
      <h2>Character</h2>
      <dl className="stats-grid">
        <div>
          <dt>Name</dt>
          <dd>{state.character.name}</dd>
        </div>
        <div>
          <dt>Origin</dt>
          <dd>{P0_DEFINITIONS.originName}</dd>
        </div>
        <div>
          <dt>Character Progress</dt>
          <dd>
            {formatTrack(
              state.character.level,
              state.character.exp,
              P0_DEFINITIONS.characterLevelThresholds
            )}
          </dd>
        </div>
        <div>
          <dt>Mining Progress</dt>
          <dd>
            {formatTrack(
              state.skills.mining.level,
              state.skills.mining.exp,
              P0_DEFINITIONS.miningLevelThresholds
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}
