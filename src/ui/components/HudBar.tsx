import { currentStats } from '../../core/equipment';
import { CHARACTER_THRESHOLDS, getLevelThreshold } from '../../core/progression';
import type { GameState } from '../../core/types';
import { Bar } from './Bar';

interface HudBarProps {
  state: GameState;
}

/** Always-visible character summary. Numbers are formatted differently from the Character
 *  panel on purpose, so each text appears once on the page. */
export function HudBar({ state }: HudBarProps) {
  const stats = currentStats(state);
  const { level, exp } = state.character;
  const nextLevelExp = getLevelThreshold(level, CHARACTER_THRESHOLDS);
  const lifeNumber = state.rebirth.lifeId.replace(/^life-/, '');

  return (
    <div className="hud" aria-label="Character status">
      <span className="hud-name">{state.character.name}</span>
      <span className="hud-stat">
        <span>
          Lv <strong className="num">{level}</strong>
        </span>
        {nextLevelExp !== null && (
          <Bar value={exp} max={nextLevelExp} tone="exp" label="Character EXP" />
        )}
      </span>
      <span className="hud-stat">
        <span>HP</span>
        <Bar value={state.character.currentHp} max={stats.maxHp} tone="hp" label="Health" />
        <strong className="num">
          {state.character.currentHp}/{stats.maxHp}
        </strong>
      </span>
      <span className="hud-stat hud-gold">
        <strong className="num">{state.wallet.gold}</strong> gold
      </span>
      <span className="hud-spacer" />
      <span className="hud-stat">
        <span className="chip">Life {lifeNumber}</span>
        <span className={`chip${state.offlineConsent ? ' chip-active' : ''}`}>
          Offline {state.offlineConsent ? 'on' : 'off'}
        </span>
      </span>
    </div>
  );
}
