import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { GameCoordinator } from '../app/coordinator';
import { CONTENT, type NodeId, type RecipeId } from '../core/content';
import type { EnhanceTarget } from '../core/enhancement';
import { computeStatsForState } from '../core/modifiers';
import { getSkillPoints } from '../core/skill-tree';
import type { RepeatMode } from '../core/types';
import './App.css';
import { CombatPanel } from './components/CombatPanel';
import { EnhanceModal } from './components/EnhanceModal';
import { EquipmentPanel } from './components/EquipmentPanel';
import { EventLogPanel } from './components/EventLogPanel';
import { FeedbackLayer } from './components/FeedbackLayer';
import { HomePanel } from './components/HomePanel';
import { HudBar } from './components/HudBar';
import { InventoryPanel } from './components/InventoryPanel';
import { JournalPanel } from './components/JournalPanel';
import { MainMenu } from './components/MainMenu';
import { MerchantPanel } from './components/MerchantPanel';
import { NowBar } from './components/NowBar';
import { PixelIcon } from './pixel/PixelIcon';
import { resolveTransferQty, type TransferPreset } from './drag';
import { OfflineSummaryBanner } from './components/OfflineSummaryBanner';
import { PendingLootPanel } from './components/PendingLootPanel';
import { QueuePanel } from './components/QueuePanel';
import { RebirthPanel } from './components/RebirthPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { SkillTreePanel } from './components/SkillTreePanel';
import { Snackbar } from './components/Snackbar';
import { WorldPanel } from './components/WorldPanel';
import { DockTabs, RightDock, type DockTab } from './components/RightDock';
import { Sidebar } from './components/Sidebar';
import { Stage } from './components/Stage';
import { Dashboard } from './components/Dashboard';
import { FarmPanel } from './components/FarmPanel';
import { GatherSkillPage, ProductionSkillPage } from './components/SkillPages';
import { hasStage, sceneFor, showNowBar, type PageId } from './nav';

const DOCK_COLLAPSED_KEY = 'mindsisekai.ui.dockCollapsed';
const WIDE_QUERY = '(min-width: 1280px)';

function readDockCollapsed(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(DOCK_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

/** True when the right dock is shown (CSS hides it below 1280px). */
function isWideScreen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.(WIDE_QUERY).matches === true;
}

interface AppProps {
  coordinator: GameCoordinator;
}

export function App({ coordinator }: AppProps) {
  const [page, setPage] = useState<PageId>('dashboard');
  const [dockTab, setDockTab] = useState<DockTab>('bag');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(readDockCollapsed);
  const [navExpanded, setNavExpanded] = useState(false);
  const [enhanceTarget, setEnhanceTarget] = useState<EnhanceTarget | null>(null);
  const [transferPreset, setTransferPreset] = useState<TransferPreset>('max');
  const [bagOpen, setBagOpen] = useState(false);

  const setDockCollapsedSaved = useCallback((collapsed: boolean) => {
    setDockCollapsed(collapsed);
    try {
      localStorage.setItem(DOCK_COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {
      // UI preference only; ignore storage errors.
    }
  }, []);

  /** HUD bag button / B key: the dock on wide screens, the drawer below 1280px. */
  const toggleBag = useCallback(() => {
    if (isWideScreen()) {
      setDockTab('bag');
      setDockCollapsedSaved(!(dockCollapsed === false && dockTab === 'bag'));
      return;
    }
    setDockTab('bag');
    setBagOpen((prev) => !prev);
  }, [dockCollapsed, dockTab, setDockCollapsedSaved]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && bagOpen && !enhanceTarget) {
        setBagOpen(false);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if ((e.key === 'b' || e.key === 'B') && !enhanceTarget) {
        toggleBag();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bagOpen, enhanceTarget, toggleBag]);
  const snapshot = useSyncExternalStore(
    (listener) => coordinator.subscribe(listener),
    () => coordinator.getSnapshot()
  );

  if (snapshot.status === 'loading') {
    return (
      <main className="app-shell">
        <section className="card">Loading MindsIsekai…</section>
      </main>
    );
  }

  if (snapshot.status === 'lock_denied') {
    return (
      <main className="app-shell">
        <section className="card">
          <h1>Active Session Detected</h1>
          <p role="alert" className="banner banner-error">
            {snapshot.errorMessage ?? 'Another tab already holds the exclusive writer lock.'}
          </p>
        </section>
      </main>
    );
  }

  if (snapshot.status === 'storage_error' && !snapshot.state) {
    return (
      <main className="app-shell">
        <section className="card">
          <h1>Storage Error</h1>
          <p role="alert" className="banner banner-error">
            Storage failed — mutations halted to protect your save:{' '}
            {snapshot.errorMessage ?? 'Unknown storage error'}
          </p>
        </section>
      </main>
    );
  }

  if (snapshot.status === 'menu' || !snapshot.state) {
    return (
      <main className="app-shell">
        <MainMenu
          hasSavedGame={snapshot.hasSavedGame}
          recoveredFromBackup={snapshot.recoveredFromBackup}
          errorMessage={snapshot.errorMessage}
          onNewGame={(name, originId) => void coordinator.newGame(name, originId)}
          onContinue={() => void coordinator.continueGame()}
        />
      </main>
    );
  }

  const halted = snapshot.status === 'storage_error';
  const canEquip = snapshot.state.activity.status === 'idle' && snapshot.state.encounter === null;

  // Beta: keep Auto Combat always enabled without auto-disabling on low HP or pending loot.
  const ensureBetaAutoCombat = async () => {
    const cur = coordinator.getSnapshot().state;
    if (
      !cur ||
      (cur.autoCombat.enabled &&
        cur.autoCombat.stopRules.minHpRatio === 0 &&
        !cur.autoCombat.stopRules.stopOnPendingLoot)
    ) {
      return;
    }
    await coordinator.dispatch({
      type: 'SET_AUTO_COMBAT',
      enabled: true,
      stopRules: { minHpRatio: 0, stopOnPendingLoot: false },
    });
  };

  const startEncounterWithAuto = (enemyId: Parameters<typeof coordinator.dispatch>[0] extends never ? never : 'green_slime' | 'cave_beetle' | 'ancient_guardian') => {
    void (async () => {
      await ensureBetaAutoCombat();
      await coordinator.dispatch({
        type: 'START_ENCOUNTER',
        enemyId,
        encounterId: coordinator.nextActionId('enc'),
      });
    })();
  };

  const resumeEncounterWithAuto = () => {
    void (async () => {
      await ensureBetaAutoCombat();
      await coordinator.dispatch({ type: 'RESUME_ENCOUNTER' });
    })();
  };

  const state = snapshot.state;
  const unspentSkillPoints = getSkillPoints(state).available;
  const selectPage = (next: PageId) => {
    setPage(next);
    setNavExpanded(false);
  };
  /** Opens a dock tab: the docked panel on wide screens, the drawer below 1280px. */
  const openDock = (tab: DockTab) => {
    setDockTab(tab);
    if (isWideScreen()) setDockCollapsedSaved(false);
    else setBagOpen(true);
  };
  const activityControls = {
    onToggleRepeat: (repeat: RepeatMode) =>
      void coordinator.dispatch({ type: 'SET_ACTIVITY_REPEAT', repeat }),
    onPause: () => void coordinator.dispatch({ type: 'PAUSE_ACTIVITY', reason: 'user' }),
    onResume: () => void coordinator.dispatch({ type: 'RESUME_ACTIVITY' }),
    onStop: () => void coordinator.dispatch({ type: 'STOP_ACTIVITY' }),
  };

  const startGathering = (nodeId: NodeId, repeat: RepeatMode) =>
    void coordinator.dispatch({
      type: 'START_GATHERING',
      nodeId,
      actionId: coordinator.nextActionId('gather'),
      repeat,
    });
  const startCraft = (recipeId: RecipeId, repeat: RepeatMode) =>
    void coordinator.dispatch({
      type: 'START_CRAFT',
      recipeId,
      actionId: coordinator.nextActionId('craft'),
      repeat,
    });

  const inventoryPanel = (
    <InventoryPanel
      inventory={state.inventory}
      disabled={halted}
      canEquip={canEquip}
      canUseConsumable={state.encounter === null}
      transferPreset={transferPreset}
      onChangeTransferPreset={setTransferPreset}
      equipPreview={(slotIndex) => {
        const item = state.inventory.slots[slotIndex];
        const equipSlot = item?.kind === 'equipment' ? CONTENT.items[item.itemId]?.equipSlot : undefined;
        if (item?.kind !== 'equipment' || !equipSlot) return null;
        return {
          before: computeStatsForState(state),
          after: computeStatsForState({ ...state, equipment: { ...state.equipment, [equipSlot]: item } }),
        };
      }}
      onEquip={(slotIndex) => void coordinator.dispatch({ type: 'EQUIP_ITEM', slotIndex })}
      onUseItem={(slotIndex) => void coordinator.dispatch({ type: 'USE_ITEM', slotIndex })}
      onDeposit={(bagSlotIndex, quantity) =>
        void coordinator.dispatch({ type: 'DEPOSIT_TO_STORAGE', bagSlotIndex, quantity })
      }
      onWithdraw={(storageSlotIndex) => {
        const qty = resolveTransferQty(state.home.storage.slots[storageSlotIndex], transferPreset);
        void coordinator.dispatch({ type: 'WITHDRAW_FROM_STORAGE', storageSlotIndex, quantity: qty });
      }}
      onEnhanceBag={(slotIndex) => setEnhanceTarget({ location: 'bag', slotIndex })}
      onDiscard={(slotIndex, quantity) =>
        void coordinator.dispatch({ type: 'DISCARD_ITEM', slotIndex, quantity })
      }
    />
  );
  const dockPanels: Record<DockTab, ReactNode> = {
    bag: inventoryPanel,
    equipment: (
      <EquipmentPanel
        state={state}
        disabled={halted}
        onUnequip={(equipSlot) => void coordinator.dispatch({ type: 'UNEQUIP_ITEM', equipSlot })}
        onEnhanceEquipped={(equipSlot) => setEnhanceTarget({ location: 'equipped', equipSlot })}
      />
    ),
    queue: (
      <QueuePanel
        state={state}
        disabled={halted}
        onEnqueue={(kind, targetId, repeat) => enqueue(kind, targetId, repeat)}
        onRemove={(entryId) => void coordinator.dispatch({ type: 'REMOVE_QUEUE_ENTRY', entryId })}
        onSkipHead={() => void coordinator.dispatch({ type: 'SKIP_QUEUE_HEAD' })}
        onResumeQueue={() => void coordinator.dispatch({ type: 'RESUME_QUEUE' })}
        onToggleOfflineQueue={(allowed) =>
          void coordinator.dispatch({ type: 'SET_QUEUE_OFFLINE_ALLOWED', allowed })
        }
      />
    ),
  };

  const combatPanel = (
    <CombatPanel
      state={state}
      disabled={halted}
      onStartEncounter={startEncounterWithAuto}
      onPause={() => void coordinator.dispatch({ type: 'PAUSE_ENCOUNTER', reason: 'user' })}
      onResume={resumeEncounterWithAuto}
      onRetreat={() => void coordinator.dispatch({ type: 'RETREAT' })}
      onStartDungeon={(dungeonId) =>
        void (async () => {
          await ensureBetaAutoCombat();
          await coordinator.dispatch({
            type: 'START_DUNGEON',
            dungeonId,
            runId: coordinator.nextActionId('dungeon'),
          });
        })()
      }
      onContinueDungeon={() =>
        void (async () => {
          await ensureBetaAutoCombat();
          await coordinator.dispatch({ type: 'CONTINUE_DUNGEON' });
        })()
      }
      onAbandonDungeon={() => void coordinator.dispatch({ type: 'ABANDON_DUNGEON' })}
      onUseItem={(slotIndex) => void coordinator.dispatch({ type: 'USE_ITEM', slotIndex })}
    />
  );
  const homePanel = (
    <HomePanel
      state={state}
      disabled={halted}
      transferPreset={transferPreset}
      onChangeTransferPreset={setTransferPreset}
      onDeposit={(bagSlotIndex, quantity) =>
        void coordinator.dispatch({ type: 'DEPOSIT_TO_STORAGE', bagSlotIndex, quantity })
      }
      onWithdraw={(storageSlotIndex, quantity) =>
        void coordinator.dispatch({ type: 'WITHDRAW_FROM_STORAGE', storageSlotIndex, quantity })
      }
      onUpgradeForge={() => void coordinator.dispatch({ type: 'UPGRADE_FORGE' })}
      onUpgradeBag={() => void coordinator.dispatch({ type: 'UPGRADE_BAG' })}
    />
  );

  const enqueue = (kind: 'gather' | 'craft', targetId: NodeId | RecipeId, repeat: RepeatMode) =>
    void coordinator.dispatch({
      type: 'ENQUEUE_ACTIVITY',
      entryId: coordinator.nextActionId(kind === 'gather' ? 'gather' : 'craft'),
      kind,
      targetId,
      repeat,
      offlineAllowed: true,
    });

  const renderPage = (): ReactNode => {
    switch (page) {
      case 'mining':
      case 'woodcutting':
      case 'fishing':
        return (
          <GatherSkillPage state={state} disabled={halted} skill={page} onStart={startGathering} onEnqueue={enqueue} />
        );
      case 'smithing':
      case 'crafting':
      case 'cooking':
      case 'alchemy':
        return (
          <ProductionSkillPage state={state} disabled={halted} skill={page} onStart={startCraft} onEnqueue={enqueue} />
        );
      case 'farming':
        return (
          <FarmPanel
            state={state}
            disabled={halted}
            onPlant={(plotId) => void coordinator.dispatch({ type: 'PLANT_SEED', plotId })}
            onHarvest={(plotId) =>
              void coordinator.dispatch({
                type: 'START_HARVEST',
                plotId,
                actionId: coordinator.nextActionId('harvest'),
              })
            }
          />
        );
      case 'home':
        return homePanel;
      case 'combat':
        return combatPanel;
      case 'talents':
        return (
          <SkillTreePanel
            state={state}
            disabled={halted}
            onSelectClass={(classId) => void coordinator.dispatch({ type: 'SELECT_CLASS', classId })}
            onAllocateNode={(nodeId) => void coordinator.dispatch({ type: 'ALLOCATE_SKILL_NODE', nodeId })}
            onRespec={() => void coordinator.dispatch({ type: 'RESPEC_SKILL_TREE' })}
            onStopActivity={() => void coordinator.dispatch({ type: 'STOP_ACTIVITY' })}
          />
        );
      case 'world':
        return (
          <WorldPanel
            state={state}
            disabled={halted}
            onSelectArea={(areaId) => void coordinator.dispatch({ type: 'SELECT_AREA', areaId })}
            onClaimQuest={(questId) => void coordinator.dispatch({ type: 'CLAIM_QUEST', questId })}
          />
        );
      case 'merchant':
        return (
          <MerchantPanel
            state={state}
            disabled={halted}
            onBuy={(itemId, quantity) => void coordinator.dispatch({ type: 'BUY_ITEM', itemId, quantity })}
            onSell={(slotIndex, quantity) => void coordinator.dispatch({ type: 'SELL_ITEM', slotIndex, quantity })}
          />
        );
      case 'journal':
        return <JournalPanel state={state} />;
      case 'rebirth':
        return (
          <RebirthPanel
            state={state}
            disabled={halted}
            onConfirmRebirth={(params) => void coordinator.dispatch({ type: 'CONFIRM_REBIRTH', ...params })}
          />
        );
      case 'settings':
        return (
          <SettingsPanel
            state={state}
            recoveredFromBackup={snapshot.recoveredFromBackup}
            disabled={halted}
            onExportSave={() => coordinator.exportSaveJson()}
            onImportSave={(rawText) => coordinator.importSaveJson(rawText)}
            onExportEventLog={() => coordinator.exportEventLog()}
            onToggleOfflineConsent={(enabled) =>
              void coordinator.dispatch({ type: 'SET_OFFLINE_CONSENT', enabled })
            }
          />
        );
      case 'dashboard':
      default:
        return (
          <Dashboard
            state={state}
            disabled={halted}
            onNavigate={selectPage}
            onOpenDock={openDock}
            onClaimQuest={(questId) => void coordinator.dispatch({ type: 'CLAIM_QUEST', questId })}
            onUseItem={(slotIndex) => void coordinator.dispatch({ type: 'USE_ITEM', slotIndex })}
          />
        );
    }
  };

  return (
    <div className="game-shell" data-dock={dockCollapsed ? 'collapsed' : 'open'}>
      <Sidebar
        state={state}
        page={page}
        expanded={navExpanded}
        unspentTalentPoints={unspentSkillPoints}
        onSelect={selectPage}
        onToggleExpanded={() => setNavExpanded((open) => !open)}
      />

      <div className="main-col">
        <div className="top-stack">
          <HudBar state={state} bagOpen={bagOpen} onToggleBag={toggleBag} eventLog={<EventLogPanel events={snapshot.events} />} />
          {showNowBar(page, state) && (
            <NowBar
              state={state}
              disabled={halted}
              {...activityControls}
              onStartGather={(nodeId) => startGathering(nodeId, 'once')}
              onViewFight={() => selectPage('combat')}
            />
          )}
        </div>

        <FeedbackLayer events={snapshot.events} page={page} />
        <Snackbar message={snapshot.status === 'ready' ? snapshot.errorMessage : null} trigger={snapshot} />
        {bagOpen && (
          <div
            className="drawer-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setBagOpen(false);
            }}
          >
            <aside
              id="global-bag-drawer"
              className="drawer-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Bag"
            >
              <div className="drawer-top">
                <span className="drawer-title">
                  <PixelIcon name="backpack" scale={2} />
                  <span>Quick Bag</span>
                  <span className="meta">(B)</span>
                </span>
                <button
                  type="button"
                  className="btn-sm btn-ghost"
                  aria-label="Close Bag"
                  onClick={() => setBagOpen(false)}
                >
                  Close
                </button>
              </div>
              <DockTabs tab={dockTab} onTab={setDockTab} panels={dockPanels} />
            </aside>
          </div>
        )}
        {enhanceTarget && (
          <EnhanceModal
            state={state}
            target={enhanceTarget}
            disabled={halted}
            onClose={() => setEnhanceTarget(null)}
            onConfirm={() => {
              const target = enhanceTarget;
              setEnhanceTarget(null);
              void coordinator.dispatch({ type: 'ENHANCE_ITEM', target });
            }}
          />
        )}

        <main className="main-content">
          <OfflineSummaryBanner
            summary={snapshot.offlineSummary}
            onDismiss={() => coordinator.dismissOfflineSummary()}
          />

          {halted && (
            <div role="alert" className="banner banner-error">
              Storage write failed — mutations halted to protect your last committed save:{' '}
              {snapshot.errorMessage}
            </div>
          )}

          {hasStage(page) && (
            <Stage
              state={state}
              page={page}
              scene={sceneFor(page, state)}
              disabled={halted}
              controls={activityControls}
              events={snapshot.events}
            />
          )}

          <PendingLootPanel
            bundle={state.pendingLoot}
            disabled={halted}
            onClaimAll={() => void coordinator.dispatch({ type: 'CLAIM_PENDING_LOOT' })}
            onClaimItem={(entryId) => void coordinator.dispatch({ type: 'CLAIM_PENDING_LOOT', entryId })}
            onDiscardAll={() => void coordinator.dispatch({ type: 'DISCARD_PENDING_LOOT' })}
          />

          {renderPage()}
        </main>
      </div>

      <RightDock
        tab={dockTab}
        onTab={setDockTab}
        panels={dockPanels}
        collapsed={dockCollapsed}
        onToggleCollapsed={() => setDockCollapsedSaved(!dockCollapsed)}
      />
    </div>
  );
}
