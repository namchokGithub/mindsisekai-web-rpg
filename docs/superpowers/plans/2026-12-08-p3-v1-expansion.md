# MindsIsekai P3 V1 Expansion Plan (Gated)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Status: GATED.** P3 is a Candidate Specification (GDD Rev.04 pp.3, 5, 7, 9–11, 13–14, 22). Task 0 must produce an approved `docs/spec/p3-v1-expansion-decisions.md` (content budget + formulas) before Task 1. P3 is large: split it into **P3a (Character & Life)** and **P3b (World, Economy & Records)**, each with its own full TDD plan after Task 0.

**Goal:** Give Life and Combat paths separate, connected goals: Origin/Class, Skill Tree and Mastery, Fishing/Farming/Cooking/Alchemy, Home (storage, plots, stations), Rarity/Affix/Enhancement, Merchant with one currency, World areas, Dungeon/Boss, NPC Quests, and Journal records (Achievement, Bestiary, Collection) — with simplified, playable content.

**Architecture:** Every new system plugs into existing engines: new modifier **sources** (Origin, Class, Tree, Mastery) in the Modifier Engine with dedup by source; Fishing on the Gathering Engine; Cooking/Alchemy on the Recipe Engine; Farming as autonomous World State plots; records as reactions to committed events inside the same transaction. Content grows through the registry + validator (adds circular-prerequisite check).

**Tech Stack:** Unchanged. A routing/state library may be proposed for the larger UI (needs approval per `AGENTS.md`).

**Spec:** GDD Rev.04 (pages listed above). Prerequisite: P2 complete.

## Global Constraints (from GDD, already fixed)

- One active Origin per Life; Traits give affinity, never lock Class or Life Skills. Origin Evolution deferred.
- Start Unclassified; one active Class after requirements; no stacking of old Class effects.
- Skill Tree: one shared graph, single Root, points from Character Level milestones, allocation must connect to an opened path; respec = full reset first with preview; no build change during an affected assigned activity.
- Mastery = milestones of existing proficiency tracks (no new EXP track).
- Skill unlock states kept separate: discovered, eligible, learned, granted, equipped, usable; reason shown from core.
- Fishing: timed catch, weighted catch table, rod/bait if needed; bait consumed with output only; no minigame/weather.
- Farming: `empty → growing → ready → harvest`; seed consumed on successful plant; growth by World Time, uses no activity slot; bag full keeps plot `ready`; no watering/seasons/death/spoilage.
- Cooking/Alchemy via Recipe Engine; healing `min(amount, maxHp − currentHp)`, no revive.
- Home: storage with own capacity, plots, station unlock/upgrade as requirement/efficiency only; storage never auto-feeds recipes; one owner per item instance.
- Enhancement: preview current/next, exact cost, success chance; guaranteed upgrade first; no destruction/downgrade.
- Affix: limited pool, rolled at instance creation, persisted, never rerolled on equip/reload.
- Merchant: one currency, fixed price table, atomic buy/sell; cannot sell equipped/locked/reserved/pending items.
- World: World → Region → Area, authored; discovered/unlocked/eligible separated; area select is an instant validated transition; cannot leave an active/paused activity or dungeon run implicitly.
- Dungeon: authored encounter sequence, manual continue, pending loot blocks next step.
- Quest: `active → ready → completed/claimed`; item turn-in checks real possession and removes items with reward atomically; no offline auto-claim, no daily FOMO.
- Records: Bestiary discover on real encounter start, defeat count on victory commit; Collection on real acquisition (pending loot does not count); Achievement recognition-only first; lifetime claims never duplicate.
- Deferred, do not build: Socket & Gem, Enchanting, World Generation, Weather, Pet & Companion, Skill Evolution.

## Task 0: Decision Gate — `docs/spec/p3-v1-expansion-decisions.md`

| # | Open decision (GDD p.22 + chapter notes) | Starting point from GDD (examples only) |
| --- | --- | --- |
| D1 | Origin set + traits | Human, Dwarf, Beastkin (Spiritborn only if magic exists) |
| D2 | Class set + requirements + traits | Warrior, Artisan, Gatherer |
| D3 | Tree nodes, point milestones, respec cost | 4 branches: Combat, Survival, Gathering, Production |
| D4 | Mastery milestones per proficiency | open |
| D5 | Fishing spots, catch tables, rod/bait | open |
| D6 | Crops, plots count, growth durations, World Time day length | open |
| D7 | Cooking/Alchemy recipes and effects (out-of-combat heal? potion in combat?) | open |
| D8 | Home storage capacity, station tiers | open |
| D9 | Rarity tiers, affix pool, enhancement cap/costs/chance | guaranteed upgrade first |
| D10 | Currency name, sources/sinks, price table | one currency, fixed prices |
| D11 | Area list, access conditions | Starting Area/Home, Forest, Cavern, Ruins |
| D12 | Dungeon composition, abandon/defeat reset policy, boss phases/telegraph | Ancient Guardian (candidate); first clear manual |
| D13 | NPCs + quest list + rewards | Guide, Blacksmith, Merchant; First Tools/Harvest/Victory |
| D14 | Achievement list and rewards (recognition-only?) | recognition-only first |
| D15 | Save schema `v3 -> v4` and later `v4 -> v5` if split | — |
| D16 | Navigation UI (tabs per GDD p.16 wireframe) and whether to add a router | Overview/Activities/Combat/Inventory/Skills/World/Home/Journal/Settings |

- [ ] Write decisions doc, get approval, decide P3a/P3b split, update `AGENTS.md`.

## Review Focus

1. Removing a modifier source (unequip, class change, respec) recomputes eligibility; no leftover stacking (P3a Task 1–3).
2. An item instance never exists in two places (bag, equipment, storage, pending loot, merchant) — invariant + transfer tests (P3a Task 6, P3b Task 3).
3. Plot ready + bag full → plot stays ready; harvest later yields once (P3a Task 5).
4. Quest turn-in with items in Home storage only → rejected (possession = bag rules per decision) (P3b Task 5).
5. Affix rolls stay identical after reload and equip/unequip (P3a Task 7).

## Tasks — P3a: Character & Life

1. **Modifier sources & dedup** — source-tagged modifiers, stacking groups, caps; Origin + Class definitions; `SELECT_CLASS` with requirements and confirmation.
2. **Skill Tree** — graph content + validator (single root, connectivity, no cycles), points from level milestones, `ALLOCATE_NODE`, `RESPEC_TREE` with preview query.
3. **Mastery** — milestone table per proficiency unlocking recipes/resources/passives through the Requirement Engine.
4. **Fishing** — spot nodes on Gathering Engine, weighted catch via RNG, optional bait consumed on completion.
5. **Farming** — plot state machine on World Time; `PLANT`, `HARVEST` as assigned actions; growth in `advanceSimulation` (offline growth only if P2 policy allows).
6. **Home** — storage container with ownership transfer commands, stations as requirement/efficiency modifiers.
7. **Cooking & Alchemy + consumables** — new recipes; `USE_ITEM` heal outside encounter (and in-combat potion only if D7 says so).
8. **Rarity, Affix, Enhancement** — generation rule at instance creation; `ENHANCE_ITEM` with preview.
9. **P3a migration + regression + UI** (Character/Skills/Home/Activities tabs).

## Tasks — P3b: World, Economy & Records

1. **World & areas** — region/area registry, discovered/unlocked/eligible, `SELECT_AREA`; nodes/encounters scoped by area.
2. **Merchant & currency** — wallet, fixed prices, atomic `BUY`/`SELL`, item locks.
3. **NPC & Quest** — quest state machine driven by committed events; atomic turn-in/claim.
4. **Dungeon & Boss** — run state (sequence index), manual continue, pending-loot block, abandon/defeat policy; boss phase/telegraph with player response before resolve.
5. **Journal** — achievement/bestiary/collection ledgers as in-transaction reactions; lifetime vs per-life split ready for P4.
6. **P3b migration + regression + UI** (World/Journal tabs, Merchant screen).
7. **P3 exit check** — Life-only path and Combat path each reach their goals without forcing the other (GDD p.20 exit evidence).
