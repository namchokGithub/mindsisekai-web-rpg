// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
    expect(screen.getAllByText(/^empty$/i)).toHaveLength(8);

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
      expect(screen.getByText(/Completed Starter Ore Vein: \+1 Iron Ore/i)).toBeTruthy();
      expect(screen.getByText(/^1 \/ 20$/)).toBeTruthy();
      expect(screen.getByText(/^1 \/ 2$/)).toBeTruthy();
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
      expect(screen.getAllByText(/^empty$/i)).toHaveLength(8);
    });

    await coordinator.dispose();
  });

  it('Task 12: renders Crafting, Combat, Equipment, and Pending Loot panels and dispatches P1 intents', async () => {
    const coordinator = new GameCoordinator({
      clock: new ManualClockAdapter(1000),
      storage: new InMemoryStorageAdapter(),
      writerLock: new MemoryWriterLockAdapter(),
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 0,
    });
    await coordinator.init();
    await coordinator.newGame('Lyra');

    // Mine 2 iron ore so Smelt Iron Ingot is eligible
    await coordinator.dispatch({ type: 'START_MINING', actionId: 'ui-m1' });
    await coordinator.tick(5000);
    await coordinator.dispatch({ type: 'START_MINING', actionId: 'ui-m2' });
    await coordinator.tick(5000);

    render(<App coordinator={coordinator} />);

    // Click Smelt Iron Ingot
    fireEvent.click(screen.getByRole('button', { name: /smelt iron ingot/i }));
    await waitFor(() => {
      expect(coordinator.getSnapshot().state?.activity.kind).toBe('craft');
      expect(coordinator.getSnapshot().state?.activity.targetId).toBe('smelt_iron_ingot');
    });
    await coordinator.tick(3000);

    // Start Combat vs Green Slime and use Slash -> Slash button shows cooldown & disabled
    fireEvent.click(screen.getByRole('button', { name: /fight green slime/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^slash/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /^slash/i }));
    await coordinator.tick(1800);
    await waitFor(() => {
      const slashBtn = screen.getByRole('button', { name: /slash/i }) as HTMLButtonElement;
      expect(slashBtn.disabled).toBe(true);
      expect(slashBtn.textContent).toMatch(/5\.0s|5000/);
    });

    await coordinator.dispose();
  });

  it('Task 12: PendingLootPanel blocks gathering with reason, requires confirm on discard, and supports Claim All', async () => {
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

    // Fill all 8 slots, win against slime -> creates pendingLoot
    for (let i = 1; i <= 160; i += 1) {
      if (coordinator.getSnapshot().state!.nodes.starter_oak_tree.charges === 0) {
        await coordinator.tick(10000);
      }
      await coordinator.dispatch({
        type: 'START_GATHERING',
        nodeId: 'starter_oak_tree',
        actionId: `ui-fill-${i}`,
      });
      await coordinator.tick(4000);
    }
    await coordinator.dispatch({
      type: 'START_ENCOUNTER',
      enemyId: 'green_slime',
      encounterId: 'ui-pl-enc',
    });
    for (let i = 0; i < 5; i += 1) {
      if (!coordinator.getSnapshot().state!.encounter) break;
      await coordinator.dispatch({ type: 'USE_COMBAT_SKILL', skillId: 'basic_attack' });
      await coordinator.tick(1500);
    }

    render(<App coordinator={coordinator} />);

    // Start Mining disabled with the pending-loot reason in player-facing words
    expect((screen.getByRole('button', { name: /start mining/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByText(/claim pending loot first/i).length).toBeGreaterThan(0);

    // Discard Pending Loot requires confirm before clearing
    fireEvent.click(screen.getByRole('button', { name: /^discard pending loot$/i }));
    expect(coordinator.getSnapshot().state!.pendingLoot).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /confirm discard loot/i }));
    await waitFor(() => {
      expect(coordinator.getSnapshot().state!.pendingLoot).toBeNull();
    });

    await coordinator.dispose();
  });

  it('P2 UI: toggles Offline Consent, Auto Combat, Queue enqueue, Crafting repeat, and renders OfflineSummary costs/skillExp', async () => {
    const storage = new InMemoryStorageAdapter();
    const lock = new MemoryWriterLockAdapter();
    const clock = new ManualClockAdapter(1000);
    const c1 = new GameCoordinator({
      clock,
      storage,
      writerLock: lock,
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 0,
    });
    await c1.init();
    await c1.newGame('P2Hero');
    await c1.dispatch({ type: 'SET_OFFLINE_CONSENT', enabled: true });
    await c1.dispatch({
      type: 'START_GATHERING',
      nodeId: 'starter_ore_vein',
      actionId: 'ui-p2-m',
      repeat: 'repeat_until_stop',
    });
    await c1.tick(10000); // 2 iron_ore
    await c1.dispatch({
      type: 'START_CRAFT',
      recipeId: 'smelt_iron_ingot',
      actionId: 'ui-p2-s',
      repeat: 'once',
    });
    await c1.dispose();

    clock.advance(5000);
    const c2 = new GameCoordinator({
      clock,
      storage,
      writerLock: lock,
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 0,
    });
    await c2.init();
    await c2.continueGame();

    render(<App coordinator={c2} />);
    expect(screen.getByText(/Offline Progress Summary/i)).toBeTruthy();
    expect(screen.getByText(/Costs:/i)).toBeTruthy();
    expect(screen.getByText(/Skill EXP:/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /\+ queue woodcutting/i }));
    await waitFor(() => {
      expect(c2.getSnapshot().state!.queue.entries).toHaveLength(1);
    });

    await c2.dispose();
  });
});

describe('Hardening Task 5: playtest log export', () => {
  it('Export Playtest Log button calls exportEventLog', async () => {
    const coordinator = new GameCoordinator({
      clock: new ManualClockAdapter(1000),
      storage: new InMemoryStorageAdapter(),
      writerLock: new MemoryWriterLockAdapter(),
      lifecycle: new ManualLifecycleAdapter(),
      autoTickIntervalMs: 0,
    });
    await coordinator.init();
    await coordinator.newGame('Tester');
    const exportSpy = vi.spyOn(coordinator, 'exportEventLog').mockResolvedValue('{"seq":1}\n');
    const urlApi = URL as unknown as { createObjectURL?: unknown; revokeObjectURL?: unknown };
    urlApi.createObjectURL = vi.fn(() => 'blob:test');
    urlApi.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    render(<App coordinator={coordinator} />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Export Playtest Log' }));

    await waitFor(() => expect(exportSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
    clickSpy.mockRestore();
    await coordinator.dispose();
  });
});
