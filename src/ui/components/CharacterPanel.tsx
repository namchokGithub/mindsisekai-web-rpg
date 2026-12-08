import { CONTENT } from '../../core/content';
import { currentStats } from '../../core/equipment';
import {
  CHARACTER_THRESHOLDS,
  getLevelThreshold,
  PROFICIENCY_THRESHOLDS,
} from '../../core/progression';
import type { GameState } from '../../core/types';

interface CharacterPanelProps {
  state: GameState;
}

function formatTrack(level: number, exp: number, thresholds: readonly number[]): string {
  const threshold = getLevelThreshold(level, thresholds);
  return threshold === null ? `Lv ${level} · MAX` : `Lv ${level} · ${exp} / ${threshold}`;
}

export function CharacterPanel({ state }: CharacterPanelProps) {
  const stats = currentStats(state);
  return (
    <section className="card">
      <h2>Character</h2>
      <dl className="stats-grid">
        <div>
          <dt>Name</dt>
          <dd>{state.character.name}</dd>
        </div>
        <div>
          <dt>Origin / Class</dt>
          <dd>
            {CONTENT.origins[state.character.originId]?.name ?? state.character.originId} ·{' '}
            {CONTENT.classes[state.character.classId]?.name ?? state.character.classId}
          </dd>
        </div>
        <div>
          <dt>HP</dt>
          <dd>
            {state.character.currentHp} / {stats.maxHp}
          </dd>
        </div>
        <div>
          <dt>ATK / ARM</dt>
          <dd>
            {stats.attack} / {stats.armor}
          </dd>
        </div>
        <div>
          <dt>Character</dt>
          <dd>{formatTrack(state.character.level, state.character.exp, CHARACTER_THRESHOLDS)}</dd>
        </div>
        <div>
          <dt>Mining</dt>
          <dd>
            {formatTrack(state.skills.mining.level, state.skills.mining.exp, PROFICIENCY_THRESHOLDS)}
          </dd>
        </div>
        <div>
          <dt>Woodcutting</dt>
          <dd>
            {formatTrack(
              state.skills.woodcutting.level,
              state.skills.woodcutting.exp,
              PROFICIENCY_THRESHOLDS
            )}
          </dd>
        </div>
        <div>
          <dt>Smithing</dt>
          <dd>
            {formatTrack(
              state.skills.smithing.level,
              state.skills.smithing.exp,
              PROFICIENCY_THRESHOLDS
            )}
          </dd>
        </div>
        <div>
          <dt>Crafting</dt>
          <dd>
            {formatTrack(
              state.skills.crafting.level,
              state.skills.crafting.exp,
              PROFICIENCY_THRESHOLDS
            )}
          </dd>
        </div>
        <div>
          <dt>Combat</dt>
          <dd>
            {formatTrack(state.skills.combat.level, state.skills.combat.exp, PROFICIENCY_THRESHOLDS)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
