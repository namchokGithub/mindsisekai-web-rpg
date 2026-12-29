import { getLevelThreshold, PROFICIENCY_THRESHOLDS } from '../../core/progression';
import type { GameState } from '../../core/types';
import { isPageRunning, NAV_GROUPS, type PageId } from '../nav';
import { NAV_ICON, skillIcon } from '../pixel/icon-map';
import { PixelIcon } from '../pixel/PixelIcon';

interface SidebarProps {
  state: GameState;
  page: PageId;
  expanded: boolean;
  unspentTalentPoints: number;
  onSelect: (page: PageId) => void;
  onToggleExpanded: () => void;
}

const PAGE_ICON: Partial<Record<PageId, string>> = {
  dashboard: 'overview',
  talents: 'skills',
  world: 'world',
  merchant: 'merchant',
  home: 'home',
  journal: 'journal',
  rebirth: 'rebirth',
  settings: 'settings',
};

/** Grouped navigation: each skill shows its level, an EXP bar and a dot while it is running. */
export function Sidebar({ state, page, expanded, unspentTalentPoints, onSelect, onToggleExpanded }: SidebarProps) {
  return (
    <nav className="sidebar" aria-label="Main" data-expanded={expanded}>
      <div className="brand">
        <img src="/images/slimekai-192.png" alt="" width={36} height={36} />
        <span>MindsIsekai</span>
      </div>
      <ul className="nav-list">
        {NAV_GROUPS.map((group) => (
          <li key={group.label ?? 'top'} className="nav-group">
            {group.label && <span className="nav-group-label">{group.label}</span>}
            <ul className="nav-group-list">
              {group.entries.map((entry) => {
                const skill = entry.track ? state.skills[entry.track] : null;
                const threshold = skill ? getLevelThreshold(skill.level, PROFICIENCY_THRESHOLDS) : null;
                const icon = entry.track
                  ? skillIcon(entry.track)
                  : NAV_ICON[PAGE_ICON[entry.id] ?? ''];
                const running = isPageRunning(entry.id, state);
                return (
                  <li key={entry.id} data-secondary={entry.primary !== true}>
                    <button
                      type="button"
                      className="nav-item"
                      aria-current={page === entry.id ? 'page' : undefined}
                      onClick={() => onSelect(entry.id)}
                    >
                      <PixelIcon name={icon ?? 'star'} scale={2} />
                      <span className="nav-label">{entry.label}</span>
                      {running && (
                        <span className="nav-running" aria-hidden="true" title="Running" />
                      )}
                      {skill && <span className="nav-level num">{skill.level}</span>}
                      {entry.id === 'talents' && unspentTalentPoints > 0 && (
                        <span className="nav-badge num">
                          {unspentTalentPoints}
                          <span className="visually-hidden"> unspent talent points</span>
                        </span>
                      )}
                      {skill && (
                        <span className="nav-exp" aria-hidden="true">
                          <span
                            style={{
                              transform: `scaleX(${threshold ? Math.min(1, skill.exp / threshold) : 1})`,
                            }}
                          />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
        <li className="nav-more">
          <button type="button" className="nav-item" aria-expanded={expanded} onClick={onToggleExpanded}>
            {expanded ? 'Less' : 'More'}
          </button>
        </li>
      </ul>
    </nav>
  );
}
