# P1 Vertical Slice — Confirmed Decisions & Prototype Fixture

> **Status:** Approved baseline for P1 Vertical Slice planning & implementation (2026-12-08)
> **Parent Spec:** [MindsIsekai_Web_RPG_Prototype_GDD.pdf](./MindsIsekai_Web_RPG_Prototype_GDD.pdf) (Rev.04 · Page 20 & Page 22 Decision Boundaries)
> **Note:** Values below are **Prototype Fixture** parameters to prove the P1 Vertical Slice (`Mining/Woodcutting -> Crafting/Smithing -> Equip/Tools -> Timed Combat -> Basic Skills -> Loot/Pending Loot`), not final Production Balance.

---

## 1. Combat Timing, Tie-Break, Cooldown & Retreat

- **Tie-Break (same resolution timestamp):** `Player-first`
- **Player Actions:**
  - `Basic Attack`: duration `1,500 ms`, cooldown `0 ms`, `1.0x` Attack (Physical)
  - `Slash` (Active Skill): duration `1,800 ms`, cooldown `5,000 ms`, `1.6x` Attack (Physical)
  - `Guard` (Active Skill): duration `800 ms`, cooldown `6,000 ms`, applies encounter-only status `Guarded` (`-40%` incoming damage for `4,000 ms`, refreshes duration on reapply without stacking)
- **Retreat Policy:**
  - Validated immediate exit from encounter.
  - Preserves already-committed Current HP.
  - Grants **no** victory loot or victory EXP.
  - Clears encounter-only statuses (e.g., `Guarded`) and cancels pending actions, but **preserves skill cooldowns** across immediate re-entry to prevent restart exploits.
- **Offline Combat:** Not supported (pauses/freezes on tab hide or reload; requires manual resume).

---

## 2. Defeat Recovery Rule

- **No permadeath.**
- On Defeat: encounter terminates immediately, no uncommitted victory rewards are granted, encounter-only statuses are cleared, and out-of-combat Current HP recovers to **`50%` of Max HP** (`max(1, floor(maxHP * 0.5))`). Player must explicitly start a new encounter.

---

## 3. Reward Delivery & Pending Loot Policy

- **Pending Loot Bound:** Maximum `1` bundle per Life, maximum `4` entries per bundle.
- **Claim / Discard Actions:**
  - `Claim All`: atomic transfer of all entries when bag capacity fits all items.
  - `Claim Item`: atomic transfer of a single entry when bag capacity fits that entry.
  - `Discard Pending Loot`: requires explicit user confirmation.
- **Activity Guard:** While Pending Loot is non-empty, starting any new reward-producing activity (Gathering, Production, Combat) is blocked with explicit stop/rejection reason `pending_loot_unclaimed`.
- **Reload Safety:** Reloading restores the exact persisted Pending Loot bundle and instance IDs without rerolling.

---

## 4. RNG Algorithm

- **Algorithm:** `mulberry32` (deterministic 32-bit PRNG, zero external dependencies).
- **Persisted State:** `{ algorithm: 'mulberry32', version: 1, state: uint32 }`.
- **Transaction Safety:** Draws are staged inside the transaction; failed or rolled-back transactions never advance persisted RNG state.

---

## 5. P1 Content Set (Prototype Fixture)

### Inventory & Equipment
- **Inventory Capacity:** `8` slots; material stack limit `20`; unique equipment occupies `1` slot per instance.
- **Equipment Slots (`3` slots):** `Weapon`, `Pickaxe` (Mining Tool), `Axe` (Woodcutting Tool).
- **Ownership & Lock Rules:**
  - Equipped items do **not** occupy bag slots.
  - Equip / Unequip / Swap operations are atomic and validate slot type, requirements, and final bag capacity.
  - Equipment changes are disallowed while any activity or encounter is `running` or `paused`.

### Gathering Nodes (Shared Gathering Engine)
| Node ID | Name | Skill | Base Duration | Output | Char EXP | Skill EXP | Charges | Respawn |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `starter_ore_vein` | Starter Ore Vein | Mining | `5,000 ms` | `1 Iron Ore` | `+10` | `+5` | `2` | `10,000 ms` |
| `starter_oak_tree` | Starter Oak Tree | Woodcutting | `4,000 ms` | `1 Oak Wood` | `+10` | `+5` | `3` | `10,000 ms` |

### Production Recipes (Shared Recipe Engine, Consume-on-Completion)
| Recipe ID | Name | Skill | Inputs | Output | Duration | Char EXP | Skill EXP |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `smelt_iron_ingot` | Smelt Iron Ingot | Smithing | `2 Iron Ore` | `1 Iron Ingot` | `3,000 ms` | `+8` | `+6` |
| `craft_iron_pickaxe` | Craft Iron Pickaxe | Smithing | `2 Iron Ingot`, `1 Oak Wood` | `1 Iron Pickaxe` (`+25%` Mining Speed) | `4,000 ms` | `+12` | `+10` |
| `craft_iron_axe` | Craft Iron Axe | Smithing | `2 Iron Ingot`, `1 Oak Wood` | `1 Iron Axe` (`+25%` Woodcutting Speed) | `4,000 ms` | `+12` | `+10` |
| `craft_iron_sword` | Craft Iron Sword | Crafting | `2 Iron Ingot`, `1 Oak Wood` | `1 Iron Sword` (`+6` Flat Attack) | `4,000 ms` | `+12` | `+10` |

### Enemies (Timed 1v1 Encounters)
| Enemy ID | Name | Max HP | Attack | Armor | Attack Interval | Special Skill | Rewards |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `green_slime` | Green Slime | `30` | `6` | `2` | `2,200 ms` | None | Guaranteed: `1 Slime Gel`; Independent: `35%` `1 Iron Ore`; `+20` Char EXP, `+10` Combat EXP |
| `cave_beetle` | Cave Beetle | `65` | `11` | `6` | `2,000 ms` | `Shell Bash` (`1.4x` Attack, `6,000 ms` CD) | Guaranteed: `2 Iron Ore`; Weighted Pool (`1` draw: `70%` `1 Slime Gel`, `30%` `1 Iron Ingot`); `+40` Char EXP, `+20` Combat EXP |

---

## 6. Formula Constants & Save Schema Migration

- **EXP Thresholds (`Lv 1 -> 10` cap in P1):**
  - **Character:** Preserves P0 (`L1=50`, `L2=75`), then `round(50 × L^1.5)` up to `Lv 10` cap.
  - **Proficiency (`Mining`, `Woodcutting`, `Crafting`, `Smithing`, `Combat`):** Preserves P0 (`L1=25`), then `round(25 × L^1.5)` up to `Lv 10` cap.
- **Character Base Stats & Auto Growth (per Character Level):**
  - `Max HP = 50 + (Level - 1) × 10`
  - `Attack = 8 + (Level - 1) × 2`
  - `Armor = 2 + (Level - 1) × 1`
  - Current HP clamps to `Max HP` when `Max HP` changes and never auto-heals from equip/unequip or reload.
- **Armor Mitigation:**
  - `EffectiveArmor = max(0, Armor × (1 - pctPen) - flatPen)` (`pctPen = 0`, `flatPen = 0` in P1)
  - `Reduction = clamp(EffectiveArmor / (EffectiveArmor + K), 0, cap)` with `K = 20`, `cap = 0.75` (`75%`)
  - Minimum damage on any unshielded valid hit: `1`
- **Minimum Action Duration:** `500 ms` (clamped after `baseDuration / effectiveSpeed`, snapshotted at action start).
- **Save Schema Migration:** Bump `schemaVersion: 1 -> 2` with deterministic `v1 -> v2` migration preserving P0 character, level/EXP, and Ore while expanding inventory to `8` slots and initializing P1 skills, equipment slots, HP, pending loot (`null`), and persisted RNG state.
