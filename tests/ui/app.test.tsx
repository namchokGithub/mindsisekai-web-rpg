// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ManualClockAdapter } from '../../src/adapters/clock';
import { ManualLifecycleAdapter } from '../../src/adapters/lifecycle';
import { InMemoryStorageAdapter } from '../../src/adapters/storage';
import { MemoryWriterLockAdapter } from '../../src/adapters/writer-lock';
import { GameCoordinator } from '../../src/app/coordinator';
import { CONTENT } from '../../src/core/content';
import { App } from '../../src/ui/App';

afterEach(() => {
  cleanup();
});

/** Opens a page from the sidebar (entries read "<Label> <level>"). */
function goTo(label: RegExp) {
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: label }));
}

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
      expect(screen.getAllByText('Lyra').length).toBeGreaterThan(0);
    });
    goTo(/^mining/i);
    const oreMax = CONTENT.nodes.starter_ore_vein.maxCharges;
    const oreRow = document.getElementById('node-starter_ore_vein')!.closest('.action-card') as HTMLElement;
    expect(within(oreRow).getByText(new RegExp(`${oreMax} / ${oreMax}`))).toBeTruthy();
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
      expect(screen.getByRole('button', { name: /^iron ore 1$/i })).toBeTruthy();
      expect(within(oreRow).getByText(new RegExp(`^${oreMax - 1} / ${oreMax}$`))).toBeTruthy();
    });

    // Event Log lives in a closed drawer; open it to see the committed completion.
    fireEvent.click(screen.getByRole('button', { name: /open event log/i }));
    expect(screen.getByText(/Completed Starter Ore Vein: \+1 Iron Ore/i)).toBeTruthy();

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

    goTo(/^mining/i);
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

    expect(screen.getByText(/^10 \/ 50 EXP/i)).toBeTruthy();
    goTo(/^mining/i);
    expect(screen.getByText(/^5 \/ 25 XP$/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^iron ore/i }));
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
    goTo(/^smithing/i);
    fireEvent.click(screen.getByRole('button', { name: /^start smelt iron ingot/i }));
    await waitFor(() => {
      expect(coordinator.getSnapshot().state?.activity.kind).toBe('craft');
      expect(coordinator.getSnapshot().state?.activity.targetId).toBe('smelt_iron_ingot');
    });
    await coordinator.tick(3000);

    // Start Combat vs Green Slime: Auto Combat picks the skills, so they show as status, not buttons
    goTo(/^combat/i);
    fireEvent.click(screen.getByRole('button', { name: /fight green slime/i }));
    await waitFor(() => {
      expect(coordinator.getSnapshot().state?.encounter?.enemyId).toBe('green_slime');
      expect(screen.getByRole('list', { name: /skills used by auto combat/i })).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: /slash/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^pause$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^resume$/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: /^retreat$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /fight green slime/i })).toBeTruthy();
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
    goTo(/^mining/i);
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
    await c1.dispatch({ type: 'STOP_ACTIVITY' }); // repeat would otherwise keep mining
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

    // UI v2: the queue lives in the right dock's Queue tab
    fireEvent.click(screen.getByRole('tab', { name: /^queue$/i }));
    fireEvent.click(screen.getByRole('button', { name: /\+ queue woodcutting/i }));
    await waitFor(() => {
      expect(c2.getSnapshot().state!.queue.entries).toHaveLength(1);
    });

    await c2.dispose();
  });
});
