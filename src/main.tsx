import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SystemClockAdapter } from './adapters/clock';
import { BrowserLifecycleAdapter } from './adapters/lifecycle';
import { IndexedDbStorageAdapter } from './adapters/storage';
import { WebLocksWriterAdapter } from './adapters/writer-lock';
import { GameCoordinator } from './app/coordinator';
import { App } from './ui/App';

const coordinator = new GameCoordinator({
  clock: new SystemClockAdapter(),
  storage: new IndexedDbStorageAdapter(),
  writerLock: new WebLocksWriterAdapter(),
  lifecycle: new BrowserLifecycleAdapter(),
});

void coordinator.init();

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App coordinator={coordinator} />
    </StrictMode>
  );
}
