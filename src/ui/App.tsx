import { useEffect, useState, useSyncExternalStore } from 'react';
import type { GameCoordinator } from '../app/coordinator';
import type { NodeId } from '../core/content';
import type { EnhanceTarget } from '../core/enhancement';
import { getSkillPoints } from '../core/skill-tree';
import type { RepeatMode } from '../core/types';
import './App.css';
import { CharacterPanel } from './components/CharacterPanel';
import { CombatPanel } from './components/CombatPanel';
import { CraftingPanel } from './components/CraftingPanel';
import { EnhanceModal } from './components/EnhanceModal';
import { EquipmentPanel } from './components/EquipmentPanel';
import { EventLogPanel } from './components/EventLogPanel';
import { FeedbackLayer } from './components/FeedbackLayer';
import { GatheringPanel } from './components/GatheringPanel';
import { HomePanel } from './components/HomePanel';
import { HudBar } from './components/HudBar';
import { InventoryPanel } from './components/InventoryPanel';
import { JournalPanel } from './components/JournalPanel';
import { MainMenu } from './components/MainMenu';
import { MerchantPanel } from './components/MerchantPanel';
import { NowBar } from './components/NowBar';
import { NAV_ICON } from './pixel/icon-map';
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

type NavTab = 'overview' | 'skills' | 'home' | 'world' | 'merchant' | 'journal' | 'rebirth' | 'settings';

/** First four stay in the mobile bottom bar; the rest open from "More". */
const NAV_ITEMS: readonly { id: NavTab; label: string; secondary?: boolean }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'skills', label: 'Skills' },
  { id: 'home', label: 'Home' },
  { id: 'world', label: 'World' },
  { id: 'merchant', label: 'Merchant', secondary: true },
  { id: 'journal', label: 'Journal', secondary: true },
  { id: 'rebirth', label: 'Rebirth', secondary: true },
  { id: 'settings', label: 'Settings', secondary: true },
];

interface AppProps {
  coordinator: GameCoordinator;
}

export function App({ coordinator }: AppProps) {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [navExpanded, setNavExpanded] = useState(false);
  const [enhanceTarget, setEnhanceTarget] = useState<EnhanceTarget | null>(null);
  const [transferPreset, setTransferPreset] = useState<TransferPreset>('max');
  const [bagOpen, setBagOpen] = useState(false);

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
        setBagOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bagOpen, enhanceTarget]);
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

  const unspentSkillPoints = getSkillPoints(snapshot.state).available;
  const selectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setNavExpanded(false);
  };
  const activityControls = {
    onToggleRepeat: (repeat: RepeatMode) =>
      void coordinator.dispatch({ type: 'SET_ACTIVITY_REPEAT', repeat }),
    onPause: () => void coordinator.dispatch({ type: 'PAUSE_ACTIVITY', reason: 'user' }),
    onResume: () => void coordinator.dispatch({ type: 'RESUME_ACTIVITY' }),
    onStop: () => void coordinator.dispatch({ type: 'STOP_ACTIVITY' }),
    onStartGather: (nodeId: NodeId) =>
      void coordinator.dispatch({
        type: 'START_GATHERING',
        nodeId,
        actionId: coordinator.nextActionId('gather'),
        repeat: 'once',
      }),
  };

  return (
    <div className="game-shell">
      <nav className="sidebar" aria-label="Main" data-expanded={navExpanded}>
        <div className="brand">
          <img src="/images/slimekai-192.png" alt="" width={36} height={36} />
          <span>MindsIsekai</span>
        </div>
        <ul className="nav-list">
          {NAV_ITEMS.map((item) => (
            <li key={item.id} data-secondary={item.secondary === true}>
              <button
                type="button"
                className="nav-item"
                aria-current={activeTab === item.id ? 'page' : undefined}
                onClick={() => selectTab(item.id)}
              >
                <PixelIcon name={NAV_ICON[item.id] ?? 'star'} scale={2} />
                <span>{item.label}</span>
                {item.id === 'skills' && unspentSkillPoints > 0 && (
                  <span className="nav-badge num">
                    {unspentSkillPoints}
                    <span className="visually-hidden"> unspent skill points</span>
                  </span>
                )}
              </button>
            </li>
          ))}
          <li className="nav-more">
            <button
              type="button"
              className="nav-item"
              aria-expanded={navExpanded}
              onClick={() => setNavExpanded((open) => !open)}
            >
              {navExpanded ? 'Less' : 'More'}
            </button>
          </li>
        </ul>
      </nav>

      <div className="main-col">
        <div className="top-stack">
          <HudBar
            state={snapshot.state}
            bagOpen={bagOpen}
            onToggleBag={() => setBagOpen((prev) => !prev)}
          />
          <NowBar state={snapshot.state} disabled={halted} {...activityControls} />
        </div>

        <FeedbackLayer events={snapshot.events} />
        <Snackbar
          message={snapshot.status === 'ready' ? snapshot.errorMessage : null}
          trigger={snapshot}
        />
        <EventLogPanel events={snapshot.events} />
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
              <InventoryPanel
                inventory={snapshot.state.inventory}
                disabled={halted}
                canEquip={canEquip}
                canUseConsumable={snapshot.state.encounter === null}
                transferPreset={transferPreset}
                onChangeTransferPreset={setTransferPreset}
                onEquip={(slotIndex) => void coordinator.dispatch({ type: 'EQUIP_ITEM', slotIndex })}
                onUseItem={(slotIndex) => void coordinator.dispatch({ type: 'USE_ITEM', slotIndex })}
                onDeposit={(bagSlotIndex, quantity) =>
                  void coordinator.dispatch({ type: 'DEPOSIT_TO_STORAGE', bagSlotIndex, quantity })
                }
                onEnhanceBag={(slotIndex) => setEnhanceTarget({ location: 'bag', slotIndex })}
                onDiscard={(slotIndex, quantity) =>
                  void coordinator.dispatch({ type: 'DISCARD_ITEM', slotIndex, quantity })
                }
              />
            </aside>
          </div>
        )}
        {enhanceTarget && (
          <EnhanceModal
            state={snapshot.state}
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

          <PendingLootPanel
            bundle={snapshot.state.pendingLoot}
            disabled={halted}
            onClaimAll={() => void coordinator.dispatch({ type: 'CLAIM_PENDING_LOOT' })}
            onClaimItem={(entryId) =>
              void coordinator.dispatch({ type: 'CLAIM_PENDING_LOOT', entryId })
            }
            onDiscardAll={() => void coordinator.dispatch({ type: 'DISCARD_PENDING_LOOT' })}
          />

          {activeTab === 'skills' ? (
            <div className="layout-grid">
              <CharacterPanel state={snapshot.state} />
              <SkillTreePanel
                state={snapshot.state}
                disabled={halted}
                onSelectClass={(classId) => void coordinator.dispatch({ type: 'SELECT_CLASS', classId })}
                onAllocateNode={(nodeId) =>
                  void coordinator.dispatch({ type: 'ALLOCATE_SKILL_NODE', nodeId })
                }
                onRespec={() => void coordinator.dispatch({ type: 'RESPEC_SKILL_TREE' })}
              />
            </div>
          ) : activeTab === 'home' ? (
            <div className="layout-grid">
              <HomePanel
                state={snapshot.state}
                disabled={halted}
                transferPreset={transferPreset}
                onChangeTransferPreset={setTransferPreset}
                onPlant={(plotId) => void coordinator.dispatch({ type: 'PLANT_SEED', plotId })}
                onHarvest={(plotId) =>
                  void coordinator.dispatch({
                    type: 'START_HARVEST',
                    plotId,
                    actionId: coordinator.nextActionId('harvest'),
                  })
                }
                onDeposit={(bagSlotIndex, quantity) =>
                  void coordinator.dispatch({ type: 'DEPOSIT_TO_STORAGE', bagSlotIndex, quantity })
                }
                onWithdraw={(storageSlotIndex, quantity) =>
                  void coordinator.dispatch({
                    type: 'WITHDRAW_FROM_STORAGE',
                    storageSlotIndex,
                    quantity,
                  })
                }
                onUpgradeForge={() => void coordinator.dispatch({ type: 'UPGRADE_FORGE' })}
                onUpgradeBag={() => void coordinator.dispatch({ type: 'UPGRADE_BAG' })}
              />
              <InventoryPanel
                inventory={snapshot.state.inventory}
                disabled={halted}
                canEquip={canEquip}
                canUseConsumable={snapshot.state.encounter === null}
                transferPreset={transferPreset}
                onChangeTransferPreset={setTransferPreset}
                onEquip={(slotIndex) => void coordinator.dispatch({ type: 'EQUIP_ITEM', slotIndex })}
                onUseItem={(slotIndex) => void coordinator.dispatch({ type: 'USE_ITEM', slotIndex })}
                onDeposit={(bagSlotIndex, quantity) =>
                  void coordinator.dispatch({ type: 'DEPOSIT_TO_STORAGE', bagSlotIndex, quantity })
                }
                onWithdraw={(storageSlotIndex) => {
                  const qty = resolveTransferQty(
                    snapshot.state?.home.storage.slots[storageSlotIndex],
                    transferPreset
                  );
                  void coordinator.dispatch({
                    type: 'WITHDRAW_FROM_STORAGE',
                    storageSlotIndex,
                    quantity: qty,
                  });
                }}
                onEnhanceBag={(slotIndex) =>
                  setEnhanceTarget({ location: 'bag', slotIndex })
                }
                onDiscard={(slotIndex, quantity) =>
                  void coordinator.dispatch({ type: 'DISCARD_ITEM', slotIndex, quantity })
                }
              />
            </div>
          ) : activeTab === 'world' ? (
            <div className="layout-grid">
              <WorldPanel
                state={snapshot.state}
                disabled={halted}
                onSelectArea={(areaId) => void coordinator.dispatch({ type: 'SELECT_AREA', areaId })}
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
                onClaimQuest={(questId) => void coordinator.dispatch({ type: 'CLAIM_QUEST', questId })}
              />
              <CombatPanel
                state={snapshot.state}
                disabled={halted}
                onStartEncounter={startEncounterWithAuto}
                onUseSkill={(skillId) =>
                  void coordinator.dispatch({ type: 'USE_COMBAT_SKILL', skillId })
                }
                onPause={() => void coordinator.dispatch({ type: 'PAUSE_ENCOUNTER', reason: 'user' })}
                onResume={resumeEncounterWithAuto}
                onRetreat={() => void coordinator.dispatch({ type: 'RETREAT' })}
              />
            </div>
          ) : activeTab === 'merchant' ? (
            <div className="layout-grid">
              <MerchantPanel
                state={snapshot.state}
                disabled={halted}
                onBuy={(itemId, quantity) =>
                  void coordinator.dispatch({ type: 'BUY_ITEM', itemId, quantity })
                }
                onSell={(slotIndex, quantity) =>
                  void coordinator.dispatch({ type: 'SELL_ITEM', slotIndex, quantity })
                }
              />
            </div>
          ) : activeTab === 'journal' ? (
            <div className="layout-grid">
              <JournalPanel state={snapshot.state} />
            </div>
          ) : activeTab === 'rebirth' ? (
            <div className="layout-grid">
              <RebirthPanel
                state={snapshot.state}
                disabled={halted}
                onConfirmRebirth={(params) =>
                  void coordinator.dispatch({
                    type: 'CONFIRM_REBIRTH',
                    ...params,
                  })
                }
              />
            </div>
          ) : activeTab === 'settings' ? (
            <div className="layout-grid">
              <SettingsPanel
                state={snapshot.state}
                recoveredFromBackup={snapshot.recoveredFromBackup}
                disabled={halted}
                onExportSave={() => coordinator.exportSaveJson()}
                onImportSave={(rawText) => coordinator.importSaveJson(rawText)}
                onExportEventLog={() => coordinator.exportEventLog()}
                onToggleOfflineConsent={(enabled) =>
                  void coordinator.dispatch({ type: 'SET_OFFLINE_CONSENT', enabled })
                }
              />
            </div>
          ) : (
            <div className="overview">
              <div className="stack">
                <GatheringPanel
                  state={snapshot.state}
                  disabled={halted}
                  onStart={(nodeId, repeat) =>
                    void coordinator.dispatch({
                      type: 'START_GATHERING',
                      nodeId,
                      actionId: coordinator.nextActionId('gather'),
                      repeat,
                    })
                  }
                />
                <CraftingPanel
                  state={snapshot.state}
                  disabled={halted}
                  onStartCraft={(recipeId, repeat) =>
                    void coordinator.dispatch({
                      type: 'START_CRAFT',
                      recipeId,
                      actionId: coordinator.nextActionId('craft'),
                      repeat,
                    })
                  }
                />
                <CombatPanel
                  state={snapshot.state}
                  disabled={halted}
                  onStartEncounter={startEncounterWithAuto}
                  onUseSkill={(skillId) =>
                    void coordinator.dispatch({ type: 'USE_COMBAT_SKILL', skillId })
                  }
                  onPause={() => void coordinator.dispatch({ type: 'PAUSE_ENCOUNTER', reason: 'user' })}
                  onResume={resumeEncounterWithAuto}
                  onRetreat={() => void coordinator.dispatch({ type: 'RETREAT' })}
                />
              </div>
              <div className="stack">
                <CharacterPanel state={snapshot.state} />
                <EquipmentPanel
                  state={snapshot.state}
                  disabled={halted}
                  onUnequip={(equipSlot) => void coordinator.dispatch({ type: 'UNEQUIP_ITEM', equipSlot })}
                  onEnhanceEquipped={(equipSlot) =>
                    setEnhanceTarget({ location: 'equipped', equipSlot })
                  }
                />
                <InventoryPanel
                  inventory={snapshot.state.inventory}
                  disabled={halted}
                  canEquip={canEquip}
                  canUseConsumable={snapshot.state.encounter === null}
                  transferPreset={transferPreset}
                  onChangeTransferPreset={setTransferPreset}
                  onEquip={(slotIndex) => void coordinator.dispatch({ type: 'EQUIP_ITEM', slotIndex })}
                  onUseItem={(slotIndex) => void coordinator.dispatch({ type: 'USE_ITEM', slotIndex })}
                  onDeposit={(bagSlotIndex, quantity) =>
                    void coordinator.dispatch({ type: 'DEPOSIT_TO_STORAGE', bagSlotIndex, quantity })
                  }
                  onEnhanceBag={(slotIndex) =>
                    setEnhanceTarget({ location: 'bag', slotIndex })
                  }
                  onDiscard={(slotIndex, quantity) =>
                    void coordinator.dispatch({ type: 'DISCARD_ITEM', slotIndex, quantity })
                  }
                />
                <QueuePanel
                  state={snapshot.state}
                  disabled={halted}
                  onEnqueue={(kind, targetId, repeat) =>
                    void coordinator.dispatch({
                      type: 'ENQUEUE_ACTIVITY',
                      entryId: coordinator.nextActionId(kind === 'gather' ? 'gather' : 'craft'),
                      kind,
                      targetId,
                      repeat,
                      offlineAllowed: true,
                    })
                  }
                  onRemove={(entryId) => void coordinator.dispatch({ type: 'REMOVE_QUEUE_ENTRY', entryId })}
                  onSkipHead={() => void coordinator.dispatch({ type: 'SKIP_QUEUE_HEAD' })}
                  onResumeQueue={() => void coordinator.dispatch({ type: 'RESUME_QUEUE' })}
                  onToggleOfflineQueue={(allowed) =>
                    void coordinator.dispatch({ type: 'SET_QUEUE_OFFLINE_ALLOWED', allowed })
                  }
                />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
