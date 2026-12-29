# Hero sprite sheet (Human, no class)

Stored for future use; the game does not load these files. Standing (8 directions, 4 frames) and walking (8 directions, 8 frames), 46×74 px per frame.

- `set/`: the finished set. `frames/` has one PNG per frame (`walk_<side>_<n>.png`), `walk.png` and `stand.png` are sheets, `clips.json` and `set.json` hold timing and anchors, `index.html` is a page to walk about in (arrow keys). `normals/` is for lighting.
- `preview.gif`: the walk in all directions.
- `hero.json`: the jointed body the poses come from. `look.png`: the reference picture (current `hero` actor).
- `painted/`: the sheets painted by Codex image generation, with their prompts.
- `stand/`: the standing figure as read back; pass it as `--stand` when adding a move.

Sides: `s` faces the viewer, `e` faces right. `sw`, `w` and `nw` are mirrored from `se`, `e` and `ne`.

Made with `eight_ways.py` from https://github.com/0x0funky/agent-sprite-forge (commit 76e432e, 2026-12-28).

Known flaws: the gold cape hem changes shape when walking left or right, sleeves are greyer in `s`, `se`, `sw` and `n`, the cape emblem is only a gold bar, and there is no sword.
