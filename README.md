# mindsisekai-web-rpg

An engine-first, single-player fantasy RPG featuring character progression, life skills, combat, idle progression, and reincarnation.

## Current Milestone: P0 — Foundation / Playable Mining Prototype

- **Architecture:** `React UI` -> `Application Coordinator` -> `Headless Game Core` (pure TypeScript) <-> `Platform Adapters` (Clock, Lifecycle, IndexedDB Storage with CAS + Backup Recovery, Web Locks Exclusive Writer).
- **P0 Gameplay Loop:** New Game (name + fixed Origin) -> Mining Once (`5,000 ms` / `1 Iron Ore` / `+10` Character EXP / `+5` Mining EXP) -> Node Respawn (`2` charges, `10,000 ms` respawn) -> Inventory (`2` slots, stack limit `10`) -> Durable Save/Reload (foreground only; partial progress loads as `paused`).

## Local Development

```bash
pnpm install
pnpm dev
```

## Verification

```bash
pnpm typecheck   # TypeScript strict check
pnpm test:run    # Unit, adapter, coordinator, UI, and P0 T01-T16 regression tests
pnpm build       # Production Vite build
```
