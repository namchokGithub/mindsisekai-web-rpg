import { useSyncExternalStore } from 'react';
import type { GameCoordinator } from '../app/coordinator';
import './App.css';
import { CharacterPanel } from './components/CharacterPanel';
import { EventLogPanel } from './components/EventLogPanel';
import { InventoryPanel } from './components/InventoryPanel';
import { MainMenu } from './components/MainMenu';
import { MiningPanel } from './components/MiningPanel';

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
        <section className="card">Loading MindsIsekai P0...</section>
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

  return (
    <main className="app-shell">
      <header className="app-header">
        <h1>MindsIsekai — P0 Mining Prototype</h1>
        <span className="meta">
          Save Rev #{snapshot.state.revision}
        </span>
      </header>

      {snapshot.status === 'storage_error' && (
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

      <div className="layout-grid">
        <CharacterPanel state={snapshot.state} />
        <MiningPanel
          state={snapshot.state}
          disabled={snapshot.status === 'storage_error'}
          onStart={() =>
            void coordinator.dispatch({
              type: 'START_MINING',
              actionId: coordinator.nextActionId(),
            })
          }
          onPause={() => void coordinator.dispatch({ type: 'PAUSE_MINING', reason: 'user' })}
          onResume={() => void coordinator.dispatch({ type: 'RESUME_MINING' })}
          onStop={() => void coordinator.dispatch({ type: 'STOP_MINING' })}
        />
        <InventoryPanel
          inventory={snapshot.state.inventory}
          disabled={snapshot.status === 'storage_error'}
          onDiscard={(slotIndex, quantity) =>
            void coordinator.dispatch({ type: 'DISCARD_ITEM', slotIndex, quantity })
          }
        />
        <EventLogPanel events={snapshot.events} />
      </div>
    </main>
  );
}
