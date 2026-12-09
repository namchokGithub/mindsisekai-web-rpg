import { CONTENT, type SkillTrack } from '../../core/content';
import { currentStats } from '../../core/equipment';
import { getLevelThreshold, PROFICIENCY_THRESHOLDS } from '../../core/progression';
import type { GameState } from '../../core/types';
import { skillText } from '../labels';
import { skillIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';
import { Bar } from './Bar';

interface SkillHeaderProps {
  state: GameState;
  track: SkillTrack;
  /** Short line under the name, e.g. "Crops grow on world time". */
  note?: string;
}

const SPEED: Partial<Record<SkillTrack, { stat: 'miningSpeed' | 'woodcuttingSpeed' | 'fishingSpeed' | 'productionSpeed'; label: string }>> = {
  mining: { stat: 'miningSpeed', label: 'Mining speed' },
  woodcutting: { stat: 'woodcuttingSpeed', label: 'Woodcutting speed' },
  fishing: { stat: 'fishingSpeed', label: 'Fishing speed' },
  smithing: { stat: 'productionSpeed', label: 'Production speed' },
  crafting: { stat: 'productionSpeed', label: 'Production speed' },
  cooking: { stat: 'productionSpeed', label: 'Production speed' },
  alchemy: { stat: 'productionSpeed', label: 'Production speed' },
};

const TOOL: Partial<Record<SkillTrack, 'pickaxe' | 'axe'>> = { mining: 'pickaxe', woodcutting: 'axe' };

/** Skill page header: level, EXP bar, speed, tool and the next mastery milestone. */
export function SkillHeader({ state, track, note }: SkillHeaderProps) {
  const skill = state.skills[track];
  const threshold = getLevelThreshold(skill.level, PROFICIENCY_THRESHOLDS);
  const speed = SPEED[track];
  const speedValue = speed ? currentStats(state)[speed.stat] : null;
  const toolSlot = TOOL[track];
  const tool = toolSlot ? state.equipment[toolSlot] : null;
  const nextMastery = CONTENT.masteries.find((m) => m.track === track && m.requiredLevel > skill.level);

  return (
    <section className="card skill-header">
      <PixelIcon name={skillIcon(track) ?? 'star'} scale={3} />
      <div className="skill-header-main">
        <div className="skill-header-title">
          <h2>{skillText(track)}</h2>
          <span className="chip chip-active num">Lv {skill.level}</span>
        </div>
        <Bar value={threshold ? skill.exp : 1} max={threshold ?? 1} tone="exp" label={`${skillText(track)} EXP`} />
        <div className="row-sub">
          <span className="num meta">{threshold ? `${skill.exp} / ${threshold} XP` : 'Max level'}</span>
          {speed && speedValue !== null && (
            <span className="chip num">
              {speed.label} ×{speedValue.toFixed(2)}
            </span>
          )}
          {toolSlot && (
            <span className={`chip${tool ? '' : ' chip-missing'}`}>
              {tool
                ? `${CONTENT.items[tool.itemId]?.name ?? tool.itemId}${tool.enhancementLevel ? ` +${tool.enhancementLevel}` : ''}`
                : `No ${toolSlot}`}
            </span>
          )}
          {nextMastery && (
            <span className="chip chip-gold">
              Lv {nextMastery.requiredLevel}: {nextMastery.name}
            </span>
          )}
        </div>
        {note && <p className="meta" style={{ margin: 0 }}>{note}</p>}
      </div>
    </section>
  );
}
