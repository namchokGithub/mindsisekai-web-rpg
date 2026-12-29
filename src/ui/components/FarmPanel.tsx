import { RULES } from '../../core/content';
import { getDayPhase } from '../../core/farming';
import { countItem } from '../../core/inventory';
import type { GameState } from '../../core/types';
import { ArtImage } from '../art/ArtImage';
import { useSinceCommit } from '../hooks/useSinceCommit';
import { liveSeconds } from '../labels';
import { Bar } from './Bar';
import { SkillHeader } from './SkillHeader';

interface FarmPanelProps {
  state: GameState;
  disabled?: boolean;
  onPlant: (plotId: number) => void;
  onHarvest: (plotId: number) => void;
}

const STATUS: Record<string, { text: string; chip: string }> = {
  empty: { text: 'Empty', chip: 'chip' },
  growing: { text: 'Growing', chip: 'chip chip-active' },
  ready: { text: 'Ready', chip: 'chip chip-ok' },
};

/** Farming page: plot cards. Crops grow on world time, even while you do other things. */
export function FarmPanel({ state, disabled = false, onPlant, onHarvest }: FarmPanelProps) {
  const busy = state.activity.status !== 'idle' || state.encounter !== null;
  const seeds = countItem(state.inventory, 'wheat_seed');
  const growing = state.home.plots.some((p) => p.status === 'growing');
  const sinceCommit = useSinceCommit(state, growing);

  return (
    <>
      <SkillHeader
        state={state}
        track="farming"
        note={`${getDayPhase(state.worldTime.elapsedMs)} · Wheat seeds in bag: ${seeds} · Crops grow on world time.`}
      />
      <div className="action-grid" data-layout={state.home.plots.length <= 2 ? 'wide' : undefined}>
        {state.home.plots.map((plot) => {
          const status = STATUS[plot.status] ?? { text: plot.status, chip: 'chip' };
          const left = Math.max(0, plot.growthRemainingMs - sinceCommit);
          const titleId = `plot-${plot.plotId}`;
          return (
            <article key={plot.plotId} className="action-card" data-active={plot.status === 'ready'} aria-labelledby={titleId}>
              <div className="action-card-art">
                <ArtImage
                  kind="cards"
                  id={plot.status === 'empty' ? 'farm_plot' : 'wheat'}
                  fallbackIcon={plot.status === 'empty' ? 'wheat_seed' : 'wheat'}
                  size={96}
                />
              </div>
              <div className="action-card-head">
                <h3 className="action-card-title" id={titleId}>
                  Plot {plot.plotId + 1}
                </h3>
                <span className={status.chip}>{status.text}</span>
              </div>
              {plot.status === 'growing' && (
                <div className="action-card-progress">
                  <Bar value={RULES.wheatGrowthMs - left} max={RULES.wheatGrowthMs} tone="exp" live />
                  <span className="num meta">{liveSeconds(left)} left</span>
                </div>
              )}
              <div className="action-card-actions">
                {plot.status === 'empty' && (
                  <button type="button" className="btn-primary" disabled={disabled || seeds < 1} onClick={() => onPlant(plot.plotId)}>
                    Plant Wheat
                  </button>
                )}
                {plot.status === 'ready' && (
                  <button type="button" className="btn-primary" disabled={disabled || busy} onClick={() => onHarvest(plot.plotId)}>
                    Harvest
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
