// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ManualClockAdapter } from '../../src/adapters/clock';
import { ManualLifecycleAdapter } from '../../src/adapters/lifecycle';
import { InMemoryStorageAdapter } from '../../src/adapters/storage';
import { MemoryWriterLockAdapter } from '../../src/adapters/writer-lock';
import { GameCoordinator } from '../../src/app/coordinator';
import { App } from '../../src/ui/App';

afterEach(() => {
  cleanup();
});

describe('P0-05 Playable Web UI', () => {
  it('creates a new character, starts/pauses mining via coordinator commands, and renders committed state', async () => {
    const coordinator = new GameCoordinator({
      clock: new ManualClockAdapter(1000),
      storage: new InMemoryStorageAdapter(),
      writerLock: new MemoryWriterLockAdapter(),
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 0,
    });
    await coordinator.init();

    render(<App coordinator={coordinator} />);

    const nameInput = screen.getByLabelText(/character name/i);
    fireEvent.change(nameInput, { target: { value: 'Lyra' } });
    fireEvent.click(screen.getByRole('button', { name: /new game/i }));

    await waitFor(() => {
      expect(screen.getByText('Lyra')).toBeTruthy();
    });
    expect(screen.getByText(/2 \/ 2/)).toBeTruthy();
    expect(screen.getAllByText(/empty/i)).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /start mining/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^pause$/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /^pause$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^resume$/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /^resume$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^pause$/i })).toBeTruthy();
    });

    await coordinator.tick(5000);
    await waitFor(() => {
      expect(screen.getByText(/^Iron Ore$/i)).toBeTruthy();
      expect(screen.getByText(/Mined \+1 Iron Ore/i)).toBeTruthy();
      expect(screen.getByText(/1 \/ 10/)).toBeTruthy();
      expect(screen.getByText(/1 \/ 2/)).toBeTruthy();
    });

    await coordinator.dispose();
  });

  it('disables mining buttons when halted by storage_error', async () => {
    const storage = new InMemoryStorageAdapter();
    const coordinator = new GameCoordinator({
      clock: new ManualClockAdapter(1000),
      storage,
      writerLock: new MemoryWriterLockAdapter(),
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 0,
    });
    await coordinator.init();
    await coordinator.newGame('Lyra');

    render(<App coordinator={coordinator} />);

    storage.failNextCommitMessage = 'QuotaExceededError';
    await coordinator.dispatch({ type: 'START_MINING', actionId: 'a-err' });

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toMatch(/QuotaExceededError/i);
      expect((screen.getByRole('button', { name: /start mining/i }) as HTMLButtonElement).disabled).toBe(true);
    });

    await coordinator.dispose();
  });

  it('displays character/mining levels and supports manual discard with confirmation in InventoryPanel', async () => {
    const coordinator = new GameCoordinator({
      clock: new ManualClockAdapter(1000),
      storage: new InMemoryStorageAdapter(),
      writerLock: new MemoryWriterLockAdapter(),
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 0,
    });
    await coordinator.init();
    await coordinator.newGame('Lyra');
    await coordinator.dispatch({ type: 'START_MINING', actionId: 'ui-disc-1' });
    await coordinator.tick(5000);

    render(<App coordinator={coordinator} />);

    expect(screen.getByText(/Lv 1 · 10 \/ 50/i)).toBeTruthy();
    expect(screen.getByText(/Lv 1 · 5 \/ 25/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^discard$/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm discard/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/empty/i)).toHaveLength(2);
    });

    await coordinator.dispose();
  });
});
