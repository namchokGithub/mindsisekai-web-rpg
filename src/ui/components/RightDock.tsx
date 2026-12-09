import type { ReactNode } from 'react';
import { PixelIcon } from '../pixel/PixelIcon';

export type DockTab = 'bag' | 'equipment' | 'queue';

const TABS: readonly { id: DockTab; label: string }[] = [
  { id: 'bag', label: 'Bag' },
  { id: 'equipment', label: 'Equipment' },
  { id: 'queue', label: 'Queue' },
];

interface DockTabsProps {
  tab: DockTab;
  onTab: (tab: DockTab) => void;
  panels: Record<DockTab, ReactNode>;
}

/** Bag / Equipment / Queue tabs, shared by the right dock and the narrow-screen drawer. */
export function DockTabs({ tab, onTab, panels }: DockTabsProps) {
  return (
    <div className="dock-tabs">
      <div className="dock-tablist" role="tablist" aria-label="Bag, equipment and queue">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`dock-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`dock-panel-${t.id}`}
            className={`dock-tab${tab === t.id ? ' is-active' : ''}`}
            onClick={() => onTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`dock-panel-${tab}`} aria-labelledby={`dock-tab-${tab}`} className="dock-panel">
        {panels[tab]}
      </div>
    </div>
  );
}

interface RightDockProps extends DockTabsProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

/** Always-visible side panel on wide screens (≥ 1280px); hidden by CSS below that. */
export function RightDock({ collapsed, onToggleCollapsed, ...tabs }: RightDockProps) {
  return (
    <aside className="right-dock" data-collapsed={collapsed} aria-label="Inventory dock">
      <button
        type="button"
        className="btn-sm btn-ghost dock-collapse"
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Open inventory dock' : 'Collapse inventory dock'}
        onClick={onToggleCollapsed}
      >
        <PixelIcon name="backpack" scale={2} />
        {!collapsed && <span>Collapse</span>}
      </button>
      {!collapsed && <DockTabs {...tabs} />}
    </aside>
  );
}
