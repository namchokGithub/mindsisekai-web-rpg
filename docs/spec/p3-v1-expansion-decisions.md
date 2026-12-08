# P3 V1 Expansion — Confirmed Decisions (D1–D16)

> **Status:** Approved baseline for P3a (Character & Life) and P3b (World, Economy & Records) (2026-12-08)
> **Parent Spec:** [MindsIsekai_Web_RPG_Prototype_GDD.pdf](./MindsIsekai_Web_RPG_Prototype_GDD.pdf) (Rev.04 · pp.3, 5, 7, 9–11, 13–14, 22)
> **Plan:** [2026-12-08-p3-v1-expansion.md](../superpowers/plans/2026-12-08-p3-v1-expansion.md)

---

## Delivery Split
- **P3a (Character & Life — `schemaVersion: 3 -> 4`):** Origins, Classes, Source-Tagged Modifier Engine, Skill Tree + Respec Preview, Skill Mastery, Fishing, Farming + World Time, Home Storage + Stations, Cooking/Alchemy + Out-of-Combat Consumables, Equipment Rarity/Affix + Guaranteed Enhancement, Tabbed UI.
- **P3b (World, Economy & Records — `schemaVersion: 4 -> 5`):** World/Areas (`SELECT_AREA`), Merchant & Gold Currency, Dungeon & Boss Telegraph (`Ancient Guardian`), NPCs & Quests, Journal Records (Bestiary, Collection, Achievements).

---

## Confirmed Decision Boundaries (D1–D16)

| # | Decision | Confirmed Value / Policy |
| --- | --- | --- |
| **D1** | Origins (`1` per Life, never locks Class/Life) | `human` (`+10` Max HP, `+1` ATK), `dwarf` (`+15%` Mining Speed, `+1` ARM), `beastkin` (`+15%` Woodcutting & Fishing Speed); `wanderer` preserved for legacy P0–P2 saves. |
| **D2** | Classes (start `unclassified`, req Char Lv `2`, 1 active) | `warrior` (`+4` ATK, `+2` ARM), `artisan` (`+20%` Production Speed), `gatherer` (`+20%` Gathering Speed). Changing class replaces old source without stacking. |
| **D3** | Skill Tree (`1` Root, `4` Branches, free Respec w/ Preview) | `1` point per Character Level starting at Lv `2`. Nodes: `root` (cost 0) -> `combat_atk` (+3 ATK, 1pt) -> `combat_arm` (+2 ARM, 1pt); `surv_hp` (+15 HP, 1pt) -> `surv_hp2` (+25 HP, 2pt); `gath_spd` (+15% Mining/Woodcutting Speed, 1pt) -> `gath_fish` (+20% Fishing Speed, 1pt); `prod_spd` (+15% Production Speed, 1pt) -> `prod_adv` (+25% Production Speed, 2pt). Blocked during active/paused activity or encounter. |
| **D4** | Skill Mastery (proficiency milestones, no new EXP track) | Lv `2` in each track unlocks passive bonus: `mining` (+10% Mining Speed), `woodcutting` (+10% Woodcutting Speed), `fishing` (+10% Fishing Speed), `smithing` (+10% Production Speed), `crafting` (+10% Production Speed), `combat` (+2 ATK). |
| **D5** | Fishing (Gathering Engine, weighted catch via RNG) | `starter_pond`: `4,500 ms` base, `3` charges, `10,000 ms` respawn, weighted `80%` `raw_fish` / `20%` `herb`, `+10` Char EXP, `+5` Fishing EXP. No minigame/weather. |
| **D6** | Farming & World Time (no watering/crop death/spoilage) | `2` plots; `wheat_seed` grows in `15,000 ms` World Time (`empty -> growing -> ready -> harvest`); Harvest action `1,500 ms` yields `2 wheat` (+10 Char EXP, +8 Farming EXP); bag full keeps plot `ready`. Day/Night: `60,000 ms` per phase (`Dawn/Day/Dusk/Night`, data label only). |
| **D7** | Cooking & Alchemy + Consumables (out-of-combat heal only) | `cook_grilled_fish` (`1 raw_fish` -> `1 grilled_fish`, `3,000 ms`, heals `+20 HP`), `brew_healing_potion` (`1 herb + 1 slime_gel` -> `1 healing_potion`, `3,500 ms`, heals `+35 HP`). `USE_ITEM` clamps to `maxHp`, never revives, blocked in combat. |
| **D8** | Home (UI only, no tile building) | Home Storage `8` slots (`DEPOSIT_TO_STORAGE` / `WITHDRAW_FROM_STORAGE`, never auto-feeds recipes, strict single-owner invariant) + Station `Forge` Lv `1 -> 2` (cost `2 iron_ingot`, grants `+15%` Production Speed). |
| **D9** | Rarity, Affix & Enhancement | Rarity rolled once at equipment creation via persisted `mulberry32` RNG: `common` (75%, 0 affixes) / `uncommon` (25%, 1 affix from `sturdy` +1 ARM, `sharp` +2 ATK, `swift` +10% Mining/Woodcutting Speed). Never rerolled. Enhancement: guaranteed `100%` success `+0 -> +3` max (`1 iron_ingot`/level; `+2` ATK for weapon, `+10%` gathering speed for tools; pure preview query). |
| **D10** | Economy / Merchant (P3b) | Single currency `Gold` (starts `20`), fixed Buy/Sell table (`wheat_seed` 5g, `herb` 8g; sell materials/unequipped items only). |
| **D11** | World & Areas (P3b) | `starting_home` (Lv 1), `whispering_forest` (Lv 1), `iron_cavern` (Lv 2), `ancient_ruins` (Lv 3). Instant validated `SELECT_AREA` when idle. |
| **D12** | Dungeon & Boss (P3b) | `ruins_dungeon`: Stage 1 `cave_beetle` -> manual `CONTINUE_DUNGEON` -> Stage 2 Boss `ancient_guardian` (`110 HP`, `14 ATK`, `8 ARM`, Phase 2 at `<=50%` HP, Telegraph `quake_slam` `2.0x` with `3,000 ms` telegraph). Pending loot blocks advancing. |
| **D13** | NPCs & Quests (P3b) | `q_first_tools`, `q_first_harvest`, `q_first_victory` (`active -> ready -> claimed`, atomic turn-in & reward claim). |
| **D14** | Journal Records (P3b) | `Bestiary` (discovered/defeated), `Collection` (acquired item IDs, excludes pending loot), `Achievements` (recognition-only: `first_gather`, `first_craft`, `first_victory`, `first_boss_clear`). |
| **D15** | Save Schema & Migration | `v3 -> v4` for P3a, `v4 -> v5` for P3b; deterministic full chain `v1 -> v2 -> v3 -> v4 -> v5`. |
| **D16** | Navigation UI | Plain React state tab bar (no extra router library): `Overview / Activities / Combat / Inventory / Skills / World / Home / Journal`. |
