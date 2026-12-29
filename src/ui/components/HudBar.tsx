import { useEffect, useRef, useState, type ReactNode } from 'react';
import { currentStats } from '../../core/equipment';
import { CHARACTER_THRESHOLDS, getLevelThreshold } from '../../core/progression';
import type { GameState } from '../../core/types';
import { Bar } from './Bar';
import { PixelIcon } from '../pixel/PixelIcon';

interface HudBarProps {
  state: GameState;
  bagOpen?: boolean;
  onToggleBag?: () => void;
  /** Event Log button; it lives here so it never covers the page. */
  eventLog?: ReactNode;
}

/** Always-visible character summary. Numbers are formatted differently from the Character
 *  panel on purpose, so each text appears once on the page. */
export function HudBar({ state, bagOpen = false, onToggleBag, eventLog }: HudBarProps) {
  const stats = currentStats(state);
  const { level, exp } = state.character;
  const nextLevelExp = getLevelThreshold(level, CHARACTER_THRESHOLDS);
  const lifeNumber = state.rebirth.lifeId.replace(/^life-/, '');
  const bagUsed = state.inventory.slots.filter((s) => s !== null).length;
  const bagSlots = state.inventory.slots.length; // grows with bag upgrades
  const bagFull = bagUsed >= bagSlots;

  // Brief glow when the character level goes up (not on first render).
  const prevLevel = useRef(level);
  const [levelPop, setLevelPop] = useState(false);
  useEffect(() => {
    if (level > prevLevel.current) {
      setLevelPop(true);
      const timer = window.setTimeout(() => setLevelPop(false), 1200);
      prevLevel.current = level;
      return () => window.clearTimeout(timer);
    }
    prevLevel.current = level;
  }, [level]);

  return (
    <div className="hud" aria-label="Character status">
      <span className="hud-name">{state.character.name}</span>
      <span className="hud-stat">
        <span className={levelPop ? 'level-pop' : undefined}>
          Lv <strong className="num">{level}</strong>
        </span>
        {nextLevelExp !== null && (
          <Bar value={exp} max={nextLevelExp} tone="exp" label="Character EXP" />
        )}
      </span>
      <span className="hud-stat">
        <PixelIcon name="heart" scale={1} />
        <span className="visually-hidden">HP</span>
        <Bar value={state.character.currentHp} max={stats.maxHp} tone="hp" label="Health" />
        <strong className="num">
          {state.character.currentHp}/{stats.maxHp}
        </strong>
      </span>
      <span className="hud-stat hud-gold">
        <PixelIcon name="coin" scale={1} />
        <strong className="num">{state.wallet.gold}</strong> gold
      </span>
      <span className="hud-spacer" />
      <span className="hud-stat">
        {onToggleBag && (
          <button
            type="button"
            className={`btn-sm hud-bag-btn${bagOpen ? ' btn-primary' : bagFull ? ' hud-bag-full' : ''}`}
            aria-expanded={bagOpen}
            aria-controls="global-bag-drawer"
            title="Open Bag (B)"
            onClick={onToggleBag}
          >
            <PixelIcon name="backpack" scale={1} />
            <span>Bag</span>
            <span className="num">
              {bagUsed}/{bagSlots}
            </span>
          </button>
        )}
        <span className="chip">Life {lifeNumber}</span>
        <span className={`chip${state.offlineConsent ? ' chip-active' : ''}`}>
          Offline {state.offlineConsent ? 'on' : 'off'}
        </span>
        {eventLog}
      </span>
    </div>
  );
}
