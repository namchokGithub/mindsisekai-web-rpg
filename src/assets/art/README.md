# Art assets

Drop PNG files here; the UI picks them up by file name (Vite `import.meta.glob`), no code change needed.
Missing files fall back to the built-in 16×16 pixel icons or a plain themed panel.

| Folder | Native size | File name = | Example |
| --- | --- | --- | --- |
| `backgrounds/` | 320×180 | scene id | `mine.png`, `forest.png`, `iron_cavern.png` |
| `actors/` | 64×64 | origin or enemy id | `human.png`, `green_slime.png` |
| `cards/` | 32×32 | node, recipe, area or dungeon id | `starter_oak_tree.png`, `smelt_iron_ingot.png` |
| `icons/` | 16×16 | item id (optional override) | `iron_ore.png` |

Draw at native size (do not pre-scale). Larger, non-pixel images also work: anything more than 2× the display size is scaled smoothly instead of pixelated (e.g. a 1672×941 background). Keep the same aspect ratio (backgrounds 16:9, actors and cards square). Full list and composition rules: `docs/superpowers/specs/2026-12-09-ui-v2-design.md` §2.0 and §4.
