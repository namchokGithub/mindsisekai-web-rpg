# Art assets

Drop PNG or WebP files here; the UI picks them up by file name (Vite `import.meta.glob`), no code change needed.
Missing files fall back to the built-in 16×16 pixel icons or a plain themed panel.

| Folder | Native size | File name = | Example |
| --- | --- | --- | --- |
| `backgrounds/` | 1280×720 WebP (or 320×180 pixel PNG) | scene id | `mine.webp`, `forest.webp`, `iron_cavern.webp` |
| `actors/` | 64×64 | enemy id, or player art (below) | `green_slime.webp`, `hero_warrior.webp` |
| `cards/` | 32×32 | node, recipe, area or dungeon id | `starter_oak_tree.png`, `smelt_iron_ingot.png` |
| `icons/` | 16×16 | item id (optional override) | `iron_ore.png` |

**Player art** changes with the class. The UI uses the first file that exists: `<origin>_<class>`, `hero_<class>`, `<origin>`, then `hero` (Unclassified skips the class steps). So `hero.webp` plus `hero_warrior`, `hero_artisan` and `hero_gatherer` cover every origin; add e.g. `dwarf_warrior.webp` later to give one origin its own look.

Two kinds of art work:

- **True pixel art** at the native size above (do not pre-scale): scaled up with crisp edges.
- **High-resolution art**: anything more than 2× its display size is scaled smoothly. Keep it about 2× the display size and save as WebP so the game stays light: backgrounds 1280×720, actors 256×256, cards 192×192.

Keep the aspect ratio: backgrounds 16:9, actors and cards square. If a file exists in both formats, keep only one.

Originals stay in `art-source/` (outside the game bundle). Convert a background with:

```
cwebp -q 85 -resize 1280 720 art-source/backgrounds/<id>.png -o src/assets/art/backgrounds/<id>.webp
``` Full list and composition rules: `docs/superpowers/specs/2026-12-09-ui-v2-design.md` §2.0 and §4.
