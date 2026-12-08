# mindsisekai-web-rpg

An engine-first, single-player fantasy RPG featuring character progression, life skills, combat, idle progression, and reincarnation.

## Current Milestone: P1 — Vertical Slice (Implemented on top of P0 Foundation)

- **Architecture:** `React UI` -> `Application Coordinator` -> `Headless Game Core` (pure TypeScript) <-> `Platform Adapters` (Clock, Lifecycle, IndexedDB Storage with CAS + Backup Recovery + `v1 -> v2` Migration, Web Locks Exclusive Writer).
- **Playable Vertical Slice Loop:**
  - **Gathering:** Mining (`Starter Ore Vein`) & Woodcutting (`Starter Oak Tree`) on Shared Gathering Engine
  - **Production:** Smelting & Crafting (`Iron Ingot`, `Iron Pickaxe`, `Iron Axe`, `Iron Sword`) on Shared Recipe Engine (consume-on-completion)
  - **Equipment & Modifiers:** Atomic Equip/Unequip/Swap (`Weapon`, `Pickaxe`, `Axe`) driving gathering speed and combat stats
  - **Timed 1v1 Combat:** `Green Slime` & `Cave Beetle`, `Basic Attack` / `Slash` / `Guard`, player-first tie-break, Defeat 50% HP recovery, Retreat preserving cooldowns
  - **Rewards & Pending Loot:** Persisted `mulberry32` RNG, bounded Pending Loot (`Claim All` / `Claim Item` / `Discard` with confirmation)

## Local Development

```bash
pnpm install
pnpm dev
```

## Verification

```bash
pnpm typecheck   # TypeScript strict check
pnpm test:run    # Core, adapter, coordinator, UI, P0 T01-T16, and P1 V01-V20 regression suites
pnpm build       # Production Vite build
```
