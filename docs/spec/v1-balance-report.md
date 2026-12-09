# MindsIsekai V1 Balance Report (P4 Task 6)

> Generated against P4 Headless Core (`schemaVersion: 6`) via `tests/balance/balance-harness.test.ts`.

## Key Balance Invariants Verified

1. **Bounded Legacy Curve (`D3`):**
   - Formula: `B(R) = 0.50 * R / (R + 4)` (Gathering Speed only: `miningSpeed`, `woodcuttingSpeed`, `fishingSpeed`).
   - `R = 0`: `+0.0%` | `R = 1`: `+10.0%` | `R = 2`: `+16.7%` | `R = 4`: `+25.0%` | `R -> inf`: `< +50.0%`.
   - Combat stats (`attack`, `armor`, `maxHp`) and production speed are completely unaffected by Legacy, preventing multiplicative power-creep.
2. **Online Repeat vs. Offline Reconciliation Parity (`D5`):**
   - Running `starter_ore_vein` (`baseDurationMs: 5000`, `maxCharges: 2` at the time of this report — raised to `3` on 2026-12-09, `respawnMs: 10000`) for a 10-minute window (`600,000 ms`) produces identical ore output online (`1000 ms` ticks) and offline (`reconcileOffline`), with node depletion & respawn cycles properly gating throughput.
3. **Inventory Pressure & Economy (`D5`):**
   - `8` bag slots × `20` material stack limit = `160` max material units before bag-full stop (`inventory_full`), preventing unbounded AFK/offline accumulation.
   - Merchant prices (`iron_ore: 4g`, `oak_wood: 3g`, `iron_ingot: 10g`, `wheat_seed: 5g` buy) keep crafting and quest rewards meaningful without trivializing progression.
4. **Combat Baseline:**
   - Level 1 Wanderer (`50 HP`, `8 ATK`, `2 ARM`) defeats `Green Slime` (`30 HP`, `6 ATK`, `1 ARM`) cleanly using `Basic Attack` and earns `+20 Char EXP` and `+10 Combat EXP`.
   - `Ancient Guardian` (`110 HP`, `14 ATK`, `8 ARM`, Phase 2 `quake_slam` `2.0x` telegraph) requires Level 3+ progression, equipment, and `Guard` mitigation (`0.6x`).
