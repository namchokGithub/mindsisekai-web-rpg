# AGENTS

Shared instructions for AI coding agents working in this repository, regardless of the model or tool being used.

## AGENTS.md Maintenance

- On initialization, inspect the repository, README, dependency manifests, lockfiles, configuration files, and relevant documentation.
- Populate project-specific sections using verified information. Replace placeholders and omit categories that do not apply.
- Distinguish existing implementation from planned features. Never invent files, dependencies, commands, or policies.
- Keep project context concise and update it when relevant facts change, within the approved scope.
- Preserve shared rules and existing user-defined policies. Obtain explicit approval before changing behavioral, testing, or approval policies.
- Report unresolved information rather than guessing.

## Project Summary

- **Project:** MindsIsekai (`mindsisekai-web-rpg`)
- **Description:** Engine-first, single-player Fantasy Life Simulation RPG / Isekai Web Prototype (V1). Text-based / UI-driven gameplay (buttons, cards, icons, progress bars, combat log) focusing on Game Core before Pixel Rendering.
- **Core Features:**
  - **Existing Implementation (P0 Foundation + P1 Vertical Slice + P2 Shared Progression + P3a Character & Life + P3b World, Economy & Records + P4 V1 Playable + Pre-Playtest Core Hardening — Save v7):**
    - **P0 Foundation:** Character Creation, Finite Resource Nodes & Respawn, Dual EXP & Level Thresholds, Inventory with Manual Discard Confirmation, Foreground Activity Lifecycle, Durable IndexedDB Save/Reload with Exclusive Writer (Web Locks) + CAS + Backup Recovery.
    - **P1 Vertical Slice:** Shared Gathering Engine (`Mining` + `Woodcutting`), Shared Recipe Engine (`Smithing` + `Crafting`), Equipment (`Weapon`/`Pickaxe`/`Axe`), Modifier Engine, Persisted `mulberry32` RNG, Timed 1v1 Combat, Bounded Pending Loot, `v1 -> v2` Save Migration.
    - **P2 Shared Progression:** Unified multi-boundary `advanceSimulation`, Repeat (AFK), Online Auto Combat, Bounded FIFO Activity Queue, Opt-in Offline Reconciliation (`8h` cap, negative-clock anomaly, committed `OfflineSummary`), `v2 -> v3` Save Migration.
    - **P3a Character & Life:** Source-tagged Modifier Engine (dedup by source), Origins (`human`/`dwarf`/`beastkin`), Classes (`warrior`/`artisan`/`gatherer`), Shared Skill Tree + Respec Preview, Skill Mastery Lv2 milestones, Fishing (`starter_pond` weighted catch), Autonomous World Time Farming (`2` plots + Day/Night phases), Home Storage (single-owner transfer, never auto-feeds recipes; `8` slots in P3a, unlimited since 0.1.0-beta.2) + Forge Lv2, Cooking/Alchemy + Out-of-Combat Consumables, Equipment Rarity/Affix + Guaranteed Enhancement (`+1..+3`), `v3 -> v4` Save Migration, and Tabbed UI (`Overview / Skills / Home`).
    - **P3b World, Economy & Records:** World Areas (`starting_home`, `whispering_forest`, `iron_cavern`, `ancient_ruins`), Single-Currency Gold Merchant (atomic Buy/Sell from bag only), 2-Stage Dungeon (`ruins_dungeon`) with Pending Loot continue gate and `ancient_guardian` Boss Phase 2 + `quake_slam` telegraph, NPC Quests (`q_first_tools`, `q_first_harvest` bag-only turn-in, `q_first_victory`), Bestiary / Collection (real acquisitions only) / Achievements, `v4 -> v5` Save Migration, and `World / Merchant / Journal` UI tabs.
    - **P4 V1 Playable:** Voluntary Rebirth (`previewRebirth` pure query + atomic `CONFIRM_REBIRTH` with stale-preview guard & pending loot discard confirmation), Bounded Legacy (`B(R) = 0.50 * R / (R + 4)` on Gathering Speed only), Lifetime Achievement Claim Ledger, Save JSON Export/Import (`src/core/save-io.ts` + `src/adapters/file-io.ts`) with backup rotation, Full `v1 -> v2 -> v3 -> v4 -> v5 -> v6` Migration Chain & stored fixtures (`tests/migration/fixtures/`), Headless Balance Harness (`tests/balance/balance-harness.test.ts`), `Rebirth / Settings` UI tabs, and V1 Acceptance Gate (`tests/regression/v1-acceptance.test.ts`).
    - **Pre-Playtest Core Hardening (Save v7):** Bounded action identity (`src/core/action-identity.ts`: session IDs registered at start, repeat cycles via `cycleIndex`, last `256` kept), envelope `contentVersion` + content-reference validation + `CONTENT_MIGRATIONS` registry (`src/core/content-refs.ts`), committed-event identity (`src/core/events.ts`: `seq/revision/lifeId/source`), IndexedDB v2 `events` store written in the same transaction as the snapshot (last `20,000` per save), Settings "Export Playtest Log" (JSONL), `v6 -> v7` migration + fixture `tests/migration/fixtures/v6.json`, and regression `tests/regression/hardening-regression.test.ts` (H01–H10).
    - **Playtest Beta (0.1.0-beta.2, Save v7 unchanged):** Bag upgrades `8 -> 12 -> 16 -> 20` slots for gold + materials (`src/core/bag.ts`, `UPGRADE_BAG` command; size read from `inventory.slots.length`, kept through Rebirth), rebirth eligibility per life (`rebirth.bossClearedThisLife`), foreground catch-up cap `RULES.foregroundCatchUpMaxMs` (2 min; longer gaps go through offline reconciliation or pause), beta-forced Auto Combat (always on, no low-HP stop — conflicts with spec D8, decision pending), and UI quality-of-life (Quick Bag drawer `B`, drag-and-drop bag/storage, Event Log floating menu, display-only smooth timers via `src/ui/hooks/useSinceCommit.ts`). Release notes: `CHANGELOG.md`.
- **Requirements:** [MindsIsekai_Web_RPG_Prototype_GDD.pdf](file:///Users/socket9companylimited/Documents/playground/mindsisekai-web-rpg/docs/spec/MindsIsekai_Web_RPG_Prototype_GDD.pdf) (Rev.04), [p1-vertical-slice-decisions.md](file:///Users/socket9companylimited/Documents/playground/mindsisekai-web-rpg/docs/spec/p1-vertical-slice-decisions.md), [p2-shared-progression-decisions.md](file:///Users/socket9companylimited/Documents/playground/mindsisekai-web-rpg/docs/spec/p2-shared-progression-decisions.md), [p3-v1-expansion-decisions.md](file:///Users/socket9companylimited/Documents/playground/mindsisekai-web-rpg/docs/spec/p3-v1-expansion-decisions.md), and [p4-v1-playable-decisions.md](file:///Users/socket9companylimited/Documents/playground/mindsisekai-web-rpg/docs/spec/p4-v1-playable-decisions.md)
- **Plan:** [2026-12-08-v1-roadmap.md](file:///Users/socket9companylimited/Documents/playground/mindsisekai-web-rpg/docs/superpowers/plans/2026-12-08-v1-roadmap.md) (V1 Roadmap Index), [2026-12-08-p0-foundation-mining-prototype.md](file:///Users/socket9companylimited/Documents/playground/mindsisekai-web-rpg/docs/superpowers/plans/2026-12-08-p0-foundation-mining-prototype.md) (P0), and [2026-12-08-p1-vertical-slice.md](file:///Users/socket9companylimited/Documents/playground/mindsisekai-web-rpg/docs/superpowers/plans/2026-12-08-p1-vertical-slice.md) (P1)

## Tech Stack

> Status: Installed and verified for P0.

- **Language:** TypeScript (Pure TypeScript for Headless Game Core)
- **Framework &amp; Runtime:** React 19, Web Browser
- **UI &amp; Styling:** Plain CSS (`src/ui/App.css`; styling library intentionally unlocked in P0)
- **State Management:** Coordinator subscription via `useSyncExternalStore` (state library intentionally unlocked in P0)
- **Database &amp; Storage:** IndexedDB (local persistence with Exclusive Writer via Web Locks + Transactional Save Identity/Revision CAS + Backup Recovery)
- **Testing:** Vitest, `@testing-library/react`, `jsdom`, `fake-indexeddb` (plus manual real-browser verification for Writer Lock & IndexedDB)
- **Build Tools:** Vite
- **Package Manager:** pnpm
- **Deployment:** Not yet locked in Approved P0 stack

_(Authentication, Backend Service, Cloud Database, Multiplayer, and Native Desktop are explicit V1 Non-goals.)_

## Commands

```text
pnpm install         # Install dependencies
pnpm dev             # Run local Vite dev server
pnpm build           # Type check and production build (tsc --noEmit && vite build)
pnpm test            # Run Vitest in watch mode
pnpm test:run        # Run Vitest test suite once (including P0 T01-T16 regression tests)
pnpm typecheck       # Run TypeScript type check (tsc --noEmit)
```

- Use existing project scripts, tooling, package manager, and lockfile conventions once initialized.
- Respect project-specific testing and command restrictions.
- Do not deploy, publish, or run destructive commands without explicit approval, subject to the stricter Git Rules below.

## Project Structure

```text
mindsisekai-web-rpg/
  AGENTS.md                                           # Shared AI coding agent rules & project context
  README.md                                           # Repository overview & local run guide
  package.json                                        # pnpm manifest & scripts
  tsconfig.json                                       # Strict TypeScript config
  vite.config.ts                                      # Vite + Vitest config
  index.html                                          # Web entry HTML
  CHANGELOG.md                                        # Release notes (Keep a Changelog, SemVer prerelease + build date)
  slimekai.png                                        # Project image asset
  docs/
    spec/
      MindsIsekai_Web_RPG_Prototype_GDD.pdf           # V1 Web RPG Prototype GDD (Rev.04 · primary spec)
      MindsIsekai_GDD_V1_Prototype_Rev03.pdf          # V1 Game Design Overview (Rev.03 · superseded)
      p1-vertical-slice-decisions.md                  # Confirmed P1 Decision Boundaries & Prototype Fixture
    superpowers/
      plans/
        2026-12-08-v1-roadmap.md                      # V1 Phase Roadmap (P0-P4)
        2026-12-08-p0-foundation-mining-prototype.md  # P0 Implementation Plan
        2026-12-08-p1-vertical-slice.md               # P1 Vertical Slice Plan
        2026-12-08-p2-shared-progression.md           # P2 Plan (Gated)
        2026-12-08-p3-v1-expansion.md                 # P3 Plan (Gated)
        2026-12-08-p4-v1-playable.md                  # P4 Plan (Gated)
        2026-12-09-pre-playtest-core-hardening.md     # Pre-Playtest Core Hardening Plan (Save v7)
  src/
    main.tsx                                          # Composition root wiring adapters, coordinator & React UI
    core/                                             # Headless Game Core (content, rng, modifiers, combat-math, requirements, progression, inventory, activity, gathering, production, equipment, rewards, combat, migration, dispatch)
    adapters/                                         # Platform Adapters (Clock, Storage/IndexedDB, Writer Lock, Lifecycle)
    app/                                              # Application Coordinator (serialized commands, durable commit boundary)
    ui/                                               # React UI (components/, pixel/ icons, hooks/ display-only helpers, labels.ts player-readable text)
  tests/
    core/                                             # Headless core engine unit tests
    adapters/                                         # IndexedDB CAS, backup recovery, v1 migration, and writer lock tests
    app/                                              # Coordinator serialization, reload, encounter lifecycle, and failure halt tests
    ui/                                               # React UI intent & rendering tests
    regression/                                       # P0–P4 acceptance suites and hardening H01-H10
```

## Architecture Rules

- Follow existing architecture, naming conventions, and established project patterns.
- Maintain separation of concerns, clear module boundaries, and appropriate dependency direction.
- Keep business logic independent of presentation and infrastructure where appropriate.
- Prefer simple, maintainable solutions over unnecessary abstractions.
- Reuse existing components, modules, and utilities before creating new ones.
- Keep related functionality together and create directories only when needed.
- Avoid circular dependencies and unnecessary coupling.
- Preserve backward compatibility unless explicitly required otherwise.
- Obtain approval before introducing new architectural patterns or performing major refactoring.
- Document significant architectural decisions and their trade-offs.

### Project-Specific Rules

- **Engine-First 4-Layer Architecture:** `React UI` (Read Model / User Intent) -> `Application Coordinator` (Serialized Commands / Simulation / Commit) -> `Headless Game Core` (Pure Domain Rules / Content / State) <-> `Platform Adapters` (Clock / Lifecycle / Storage / Writer Lock).
- **Strict Headless Core:** `src/core/` must remain pure TypeScript with zero imports from React, DOM APIs, or IndexedDB.
- **UI Boundary:** UI only dispatches user Intent and renders Committed State; never award EXP, Loot, or mutate canonical state directly from UI.
- **Transaction Pipeline:** All state transitions must follow `Validate -> Stage State/RNG/Events -> Check Invariants -> Durable Commit -> Publish`. Reward, EXP, Input/Output, Resource Charges, and Action Identity must remain consistent.
- **Elapsed/Event-Driven Time:** Never compute rewards from FPS or timer callback counts. In P0, simulation is Foreground-only (no offline rewards; partial progress loads as `paused` and requires manual `Resume`).
- **Save Safety:** Persist versioned snapshots with a previous valid backup and Exclusive Writer + Save Identity/Revision CAS. On storage failure, halt mutations and preserve the last committed state.
- **V1 Scope Discipline:** Do not implement V1 Non-goals (Pixel Renderer, Sprite Animation, Spatial Combat, Collision, Pathfinding, Tile-based Housing, Native Desktop, Multiplayer, Backend, Auth, Cloud DB) or Deferred Systems (Origin Evolution, Skill Evolution, Socket &amp; Gem, Enchanting, World Generation, Weather, Desktop Idle Mode, Pet &amp; Companion), and do not build infrastructure without a current milestone use case.

## Working Conventions

- Inspect relevant code and documentation before proposing changes.
- Think independently, identify risks, and explain significant assumptions and trade-offs.
- Small, low-risk changes with an obvious fix (for example cosmetic UI tweaks, typo fixes, or a local change in one or two files) may be made without prior approval; report them in the completion summary.
- For anything larger or riskier — multi-module changes, architectural or behavioral changes, native input/focus/IME logic, dependency additions, or policy changes — present the proposed scope and wait for explicit approval before making changes.
- Read-only inspection and analysis may be performed to prepare a recommendation.
- Once a scope is approved, proceed within that scope without requesting repeated approval.
- Ask before expanding scope or taking consequential actions not already approved, including destructive operations, dependency additions, and changes to external services or data outside the workspace.
- Ask for clarification when requirements, authority, access, or consequences are unclear. Do not force workarounds that change the requested outcome.
- Seek collaboration when it materially improves confidence.
- Prefer evidence and verification over assumptions. Acknowledge mistakes concisely and focus on resolving them.

## Scope Control

- Implement only what is required by the approved task.
- Prefer the smallest change that fully solves the problem, without sacrificing correctness or maintainability.
- Address root causes rather than hiding symptoms.
- Avoid unrelated refactoring, formatting, speculative features, and unnecessary restructuring.
- Preserve existing functionality and unrelated user changes.
- Report unrelated issues separately instead of fixing them without approval.

## Dependency Rules

- Verify installed dependencies against project manifests and lockfiles before use. Do not assume planned dependencies are installed.
- Prefer native APIs or existing dependencies when equally effective.
- Prefer established, well-maintained libraries over complex custom implementations; do not minimize dependency count at the expense of quality.
- Evaluate new dependencies based on security, maintainability, performance, bundle size where relevant, compatibility, and development cost.
- Explain benefits and trade-offs and obtain approval before adding or installing new dependencies.

## Security &amp; Data Safety

- Never expose secrets, credentials, or sensitive data in code, logs, or responses.
- Do not hardcode credentials or bypass authentication and authorization checks.
- Validate untrusted input at appropriate boundaries.
- Do not access or modify production data without explicit approval.
- Avoid destructive operations and unsafe workarounds. Report security risks discovered during work.

## Agent &amp; Skill Usage

- Use relevant available skills when applicable; avoid loading unrelated skills unnecessarily.
- Follow project instructions and approved scope when applying skill workflows.
- Delegate independent tasks to subagents when beneficial; avoid unnecessary delegation for simple tasks.
- Give subagents clear scope, relevant context, and applicable project rules.
- Subagents may execute delegated work within the parent's approved scope without requesting separate approval. Escalate scope changes and unresolved risks to the parent.
- Verify subagent results before integrating changes. The parent agent is responsible for the final result.

## Testing &amp; Verification

- Follow the project-specific testing policy and command restrictions.
- Test only what is necessary based on the scope and impact of the changes.
- Prioritize testing business logic, critical functionality, and affected behavior.
- Do not add or run automated tests for UI-only changes, such as styling, layout, or cosmetic adjustments.
- Run only relevant tests covering modified code and affected functionality.
- Do not run the full test suite unless changes have widespread impact or the user explicitly requests it.
- Run linting, type checking, and builds only when relevant to the changes.
- Do not weaken or remove tests merely to make changes pass.
- Never claim successful verification without evidence.
- Report failed, skipped, or unavailable checks with reasons.

### Project Testing Policy

- **Planned P0 Test Stack:** Vitest for core, adapter, coordinator, UI, and P0 regression tests (`T01–T16`), plus real browser verification for Writer Lock (Web Locks), Lifecycle Detection, IndexedDB Backup/Recovery, and Save/Reload no-duplicate-reward guarantees.
- Until a testing policy is established, ask before adding or updating automated tests or running tests that may affect external systems or data. Use safe, permitted local validation where available.
- **What to test (approved 2026-12-09):** Write automated tests only for headless core rules (`src/core`: rewards, progression, combat, rebirth, migration, save/content validation) and complex or safety-critical flows (save/reload, writer lock, offline reconciliation, transaction rollback, coordinator command serialization). Prefer one test per behavior that a real bug or spec rule could break.
- **What not to test:** UI rendering, styling, layout, copy/labels, simple button-to-callback wiring already covered at the core/coordinator layer, content constant values (change-detector tests that only restate `CONTENT`/`RULES`), and third-party or platform behavior (e.g. `structuredClone`, library internals).
- **Bug fixes:** Add a regression test only when the fix changes core rules or a complex flow; put it beside the related existing test instead of duplicating an existing case.
- **Pruning:** Remove tests that fall under "What not to test" when touching their file; never remove a test just to make a change pass.

## Documentation &amp; Progress Tracking

- Keep affected documentation consistent with implementation when behavior, interfaces, architecture, or configuration changes.
- Follow existing progress tracking and completion-log conventions, if applicable.
- Do not create unnecessary documentation files or invent progress tracking requirements.

### Project Documentation Policy

- `docs/spec/MindsIsekai_Web_RPG_Prototype_GDD.pdf` (Rev.04) is the primary V1 Design Specification summarized from Notion. For P0 implementation, `Confirmed P0 Decisions (D01–D09)` take precedence over any conflicting Candidate Specifications.
- Distinguish clearly between existing implementation (P0), confirmed P1 decisions ([p1-vertical-slice-decisions.md](file:///Users/socket9companylimited/Documents/playground/mindsisekai-web-rpg/docs/spec/p1-vertical-slice-decisions.md)), and unapproved P2–P4 Candidate Specifications. P2–P4 require Consistency Review and confirming their Decision Boundaries (Rev.04 page 22) before implementation begins.

## Git Rules

- Preserve existing staged, unstaged, and untracked user changes. Do not stage unrelated changes.
- Never run `git commit` unless explicitly requested.
- Never run `git push` (including branches, tags, and force pushes) or create remote releases. Provide the exact command or instructions for the user instead.
- Do not rewrite Git history or perform destructive Git operations without explicit approval.
- Never add AI or agent attribution to commits, tags, pull requests, or release notes (including `Co-Authored-By` trailers or generated-by notices).

### Commit Message

- Use Conventional Commits: `<type>(<scope>): <summary>` (omit scope when not identifiable).
- Include a ticket reference when applicable, following the project's convention. Do not invent ticket references.
- Keep the subject line within 100 characters.
- Describe the actual purpose and impact of the change, not incidental syntax or whitespace noise. Use an appropriate type for intentionally formatting-only changes.
- When asked to generate a message for an upcoming commit, inspect Git status first. If staged changes exist, use only staged changes; otherwise inspect relevant unstaged changes and new files. Never mix staged and unstaged changes for a staged commit message.
- When suggesting a message at task completion, describe only changes made for the current task, excluding unrelated user changes, regardless of staging state.

Example: `fix(sync): preserve local drafts until remote writes succeed`

## Task Completion

After completing an implementation task:

- Summarize what changed and list important files affected.
- Report verification results, including failed or skipped checks and reasons.
- Mention unresolved issues, limitations, follow-up work, and significant assumptions or decisions.
- Suggest one concise Git commit message when code or other repository changes were made, following Git Rules. Do not commit automatically.

Subagents spawned by Superpowers must report their results to the parent agent without suggesting a Git commit message. The parent agent is responsible for reviewing the combined changes and providing the final summary, verification results, and suggested commit message.
