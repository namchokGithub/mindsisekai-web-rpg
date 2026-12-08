import { useSyncExternalStore } from 'react';
import type { GameCoordinator } from '../app/coordinator';
import './App.css';
import { CharacterPanel } from './components/CharacterPanel';
import { CombatPanel } from './components/CombatPanel';
import { CraftingPanel } from './components/CraftingPanel';
import { EquipmentPanel } from './components/EquipmentPanel';
import { EventLogPanel } from './components/EventLogPanel';
import { GatheringPanel } from './components/GatheringPanel';
import { InventoryPanel } from './components/InventoryPanel';
import { MainMenu } from './components/MainMenu';
import { OfflineSummaryBanner } from './components/OfflineSummaryBanner';
import { PendingLootPanel } from './components/PendingLootPanel';
import { QueuePanel } from './components/QueuePanel';

interface AppProps {
  coordinator: GameCoordinator;
}

export function App({ coordinator }: AppProps) {
  const snapshot = useSyncExternalStore(
    (listener) => coordinator.subscribe(listener),
    () => coordinator.getSnapshot()
  );

  if (snapshot.status === 'loading') {
    return (
      <main className="app-shell">
        <section className="card">Loading MindsIsekai P1...</section>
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
          onNewGame={(name) => void coordinator.newGame(name)}
          onContinue={() => void coordinator.continueGame()}
        />
      </main>
    );
  }

  const halted = snapshot.status === 'storage_error';
  const canEquip = snapshot.state.activity.status === 'idle' && snapshot.state.encounter === null;

  return (
    <main className="app-shell">
      <header className="app-header">
        <h1>MindsIsekai — P2 Shared Progression</h1>
        <div className="button-row" style={{ marginTop: 0 }}>
          <label className="meta">
            <input
              type="checkbox"
              checked={snapshot.state.offlineConsent}
              disabled={halted}
              onChange={(e) =>
                void coordinator.dispatch({
                  type: 'SET_OFFLINE_CONSENT',
                  enabled: e.target.checked,
                })
              }
            />{' '}
            Allow Offline Progress
          </label>
          <span className="meta">
            Save v{snapshot.state.schemaVersion} · Rev #{snapshot.state.revision}
          </span>
        </div>
      </header>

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

      {snapshot.status === 'ready' && snapshot.errorMessage && (
        <div role="alert" className="banner banner-warn">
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

      <div className="layout-grid">
        <CharacterPanel state={snapshot.state} />
        <EquipmentPanel
          state={snapshot.state}
          disabled={halted}
          onUnequip={(equipSlot) => void coordinator.dispatch({ type: 'UNEQUIP_ITEM', equipSlot })}
        />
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
          onToggleRepeat={(repeat) =>
            void coordinator.dispatch({ type: 'SET_ACTIVITY_REPEAT', repeat })
          }
          onPause={() => void coordinator.dispatch({ type: 'PAUSE_ACTIVITY', reason: 'user' })}
          onResume={() => void coordinator.dispatch({ type: 'RESUME_ACTIVITY' })}
          onStop={() => void coordinator.dispatch({ type: 'STOP_ACTIVITY' })}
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
          onToggleRepeat={(repeat) =>
            void coordinator.dispatch({ type: 'SET_ACTIVITY_REPEAT', repeat })
          }
          onPause={() => void coordinator.dispatch({ type: 'PAUSE_ACTIVITY', reason: 'user' })}
          onResume={() => void coordinator.dispatch({ type: 'RESUME_ACTIVITY' })}
          onStop={() => void coordinator.dispatch({ type: 'STOP_ACTIVITY' })}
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
        <CombatPanel
          state={snapshot.state}
          disabled={halted}
          onStartEncounter={(enemyId) =>
            void coordinator.dispatch({
              type: 'START_ENCOUNTER',
              enemyId,
              encounterId: coordinator.nextActionId('enc'),
            })
          }
          onUseSkill={(skillId) =>
            void coordinator.dispatch({ type: 'USE_COMBAT_SKILL', skillId })
          }
          onToggleAutoCombat={(enabled) =>
            void coordinator.dispatch({ type: 'SET_AUTO_COMBAT', enabled })
          }
          onPause={() => void coordinator.dispatch({ type: 'PAUSE_ENCOUNTER', reason: 'user' })}
          onResume={() => void coordinator.dispatch({ type: 'RESUME_ENCOUNTER' })}
          onRetreat={() => void coordinator.dispatch({ type: 'RETREAT' })}
        />
        <InventoryPanel
          inventory={snapshot.state.inventory}
          disabled={halted}
          canEquip={canEquip}
          onEquip={(slotIndex) => void coordinator.dispatch({ type: 'EQUIP_ITEM', slotIndex })}
          onDiscard={(slotIndex, quantity) =>
            void coordinator.dispatch({ type: 'DISCARD_ITEM', slotIndex, quantity })
          }
        />
        <EventLogPanel events={snapshot.events} />
      </div>
    </main>
  );
}
