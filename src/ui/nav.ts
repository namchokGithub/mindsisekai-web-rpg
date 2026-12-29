import { CONTENT, type NodeId, type RecipeId, type SkillTrack } from '../core/content';
import type { ActivityKind, GameState } from '../core/types';

export type PageId =
  | 'dashboard'
  | 'mining'
  | 'woodcutting'
  | 'fishing'
  | 'farming'
  | 'smithing'
  | 'crafting'
  | 'cooking'
  | 'alchemy'
  | 'combat'
  | 'talents'
  | 'world'
  | 'merchant'
  | 'home'
  | 'journal'
  | 'rebirth'
  | 'settings';

export interface NavEntry {
  id: PageId;
  label: string;
  /** Skill whose level and EXP bar show in the sidebar. */
  track?: SkillTrack;
  /** Kept in the mobile bottom bar; everything else opens from "More". */
  primary?: boolean;
}

export interface NavGroup {
  label: string | null;
  entries: readonly NavEntry[];
}

export const NAV_GROUPS: readonly NavGroup[] = [
  { label: null, entries: [{ id: 'dashboard', label: 'Dashboard', primary: true }] },
  {
    label: 'Gathering',
    entries: [
      { id: 'mining', label: 'Mining', track: 'mining' },
      { id: 'woodcutting', label: 'Woodcutting', track: 'woodcutting' },
      { id: 'fishing', label: 'Fishing', track: 'fishing' },
      { id: 'farming', label: 'Farming', track: 'farming' },
    ],
  },
  {
    label: 'Production',
    entries: [
      { id: 'smithing', label: 'Smithing', track: 'smithing' },
      { id: 'crafting', label: 'Crafting', track: 'crafting' },
      { id: 'cooking', label: 'Cooking', track: 'cooking' },
      { id: 'alchemy', label: 'Alchemy', track: 'alchemy' },
    ],
  },
  { label: 'Combat', entries: [{ id: 'combat', label: 'Combat', track: 'combat', primary: true }] },
  { label: 'Character', entries: [{ id: 'talents', label: 'Talents' }] },
  {
    label: 'World',
    entries: [
      { id: 'world', label: 'World', primary: true },
      { id: 'merchant', label: 'Merchant' },
      { id: 'home', label: 'Home', primary: true },
    ],
  },
  {
    label: 'Records',
    entries: [
      { id: 'journal', label: 'Journal' },
      { id: 'rebirth', label: 'Rebirth' },
      { id: 'settings', label: 'Settings' },
    ],
  },
];

/** Pages without a Stage (pure menus). */
const NO_STAGE: ReadonlySet<PageId> = new Set(['talents', 'journal', 'rebirth', 'settings']);

export function hasStage(page: PageId): boolean {
  return !NO_STAGE.has(page);
}

const PAGE_SCENE: Partial<Record<PageId, string>> = {
  dashboard: 'town',
  mining: 'mine',
  woodcutting: 'forest',
  fishing: 'pond',
  farming: 'farm',
  // One home interior holds the forge (left), kitchen (middle) and alchemy bench (right).
  smithing: 'home',
  crafting: 'home',
  cooking: 'home',
  alchemy: 'home',
  home: 'home',
  merchant: 'shop',
};

/** Background scene id for a page (file `src/assets/art/backgrounds/<scene>.webp|png`). */
export function sceneFor(page: PageId, state: GameState): string {
  if (page === 'combat' || page === 'world') {
    if (state.dungeon) return 'ruins_dungeon';
    const area = state.world.currentAreaId;
    return area === 'starting_home' ? 'town' : area;
  }
  return PAGE_SCENE[page] ?? 'town';
}

/** The skill page an activity belongs to. */
function pageOfActivity(kind: ActivityKind, targetId: string): PageId | null {
  if (kind === 'harvest') return 'farming';
  if (kind === 'gather') return (CONTENT.nodes[targetId as NodeId]?.skill as PageId | undefined) ?? null;
  return (CONTENT.recipes[targetId as RecipeId]?.skill as PageId | undefined) ?? null;
}

/** The skill page that owns the current activity or fight, if any. */
export function activityPage(state: GameState): PageId | null {
  if (state.encounter) return 'combat';
  const { activity } = state;
  if (activity.status === 'idle' || !activity.kind) return null;
  return pageOfActivity(activity.kind, String(activity.targetId));
}

/** Pages whose Stage plays results of this activity; the Dashboard mirrors every one. */
export function showsActivityOf(page: PageId, kind: ActivityKind, targetId: string): boolean {
  return page === 'dashboard' || pageOfActivity(kind, targetId) === page;
}

export function showsFights(page: PageId): boolean {
  return page === 'dashboard' || page === 'combat';
}

/** True while the page's skill is the one currently running (sidebar dot). */
export function isPageRunning(page: PageId, state: GameState): boolean {
  if (activityPage(state) !== page) return false;
  return state.encounter ? state.encounter.status === 'running' : state.activity.status === 'running';
}

const SKILL_PAGES: ReadonlySet<PageId> = new Set([
  'mining',
  'woodcutting',
  'fishing',
  'farming',
  'smithing',
  'crafting',
  'cooking',
  'alchemy',
]);

export function isSkillPage(page: PageId): boolean {
  return SKILL_PAGES.has(page);
}

/** True when the page's Stage plays the current activity or fight; the Dashboard mirrors anything. */
export function stageShowsWork(page: PageId, state: GameState): boolean {
  const owner = activityPage(state);
  return owner !== null && (page === 'dashboard' || owner === page);
}

/**
 * The Now bar covers pages whose Stage does not already show the current work.
 * Fights are only controlled on the Combat page, so the Dashboard keeps the bar's shortcut to it.
 */
export function showNowBar(page: PageId, state: GameState): boolean {
  if (stageShowsWork(page, state)) return page === 'dashboard' && state.encounter !== null;
  if (activityPage(state) !== null) return true;
  return !(page === 'dashboard' || page === 'combat' || isSkillPage(page));
}
