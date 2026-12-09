import { CONTENT } from '../../core/content';
import { currentStats } from '../../core/equipment';
import {
  CHARACTER_THRESHOLDS,
  getLevelThreshold,
  PROFICIENCY_THRESHOLDS,
} from '../../core/progression';
import type { GameState } from '../../core/types';
import { skillText } from '../labels';
import { skillIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface CharacterPanelProps {
  state: GameState;
}

function formatTrack(level: number, exp: number, thresholds: readonly number[]): string {
  const threshold = getLevelThreshold(level, thresholds);
  return threshold === null ? `Lv ${level} · MAX` : `Lv ${level} · ${exp} / ${threshold}`;
}

const SKILL_ORDER = [
  'mining',
  'woodcutting',
  'fishing',
  'farming',
  'smithing',
  'crafting',
  'cooking',
  'alchemy',
  'combat',
] as const;

/** Name, HP and gold live in the HUD; this card is the detailed progression sheet. */
export function CharacterPanel({ state }: CharacterPanelProps) {
  const stats = currentStats(state);
  return (
    <section className="card">
      <div className="card-head">
        <h2>Character</h2>
        <span className="meta">
          {CONTENT.origins[state.character.originId]?.name ?? state.character.originId} ·{' '}
          {CONTENT.classes[state.character.classId]?.name ?? state.character.classId}
        </span>
      </div>
      <div className="row-sub">
        <span className="chip">
          HP {state.character.currentHp} / {stats.maxHp}
        </span>
        <span className="chip">ATK {stats.attack}</span>
        <span className="chip">ARM {stats.armor}</span>
      </div>
      <dl className="skill-list">
        <div>
          <dt>
            <PixelIcon name="star" scale={1} /> Character
          </dt>
          <dd className="num">
            {formatTrack(state.character.level, state.character.exp, CHARACTER_THRESHOLDS)}
          </dd>
        </div>
        {SKILL_ORDER.filter((track) => state.skills[track]).map((track) => (
          <div key={track}>
            <dt>
              {skillIcon(track) && <PixelIcon name={skillIcon(track)!} scale={1} />} {skillText(track)}
            </dt>
            <dd className="num">
              {formatTrack(state.skills[track].level, state.skills[track].exp, PROFICIENCY_THRESHOLDS)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
