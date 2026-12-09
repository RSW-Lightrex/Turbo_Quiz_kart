# Characters batch — report (2026-12-09)

Scripted Blender build (`charlib.py`, shared seated body + head on the NECK pivot), exported body/head separately,
converted with `tools/glb2js.mjs`, all checked (0 bad refs, 0 non-unit normals). Licence: original work, no external assets.

| # | Key | Character | Tris (body + head in game) | Fixes during look |
|---|-----|-----------|------|------|
| 1 | pipa | penguin | 4738 + 7284 | eyes hidden under the face → ray-cast placement |
| 2 | zaza | frog | 6146 + 6674 | smile buried → placed on the surface |
| 3 | coco | monkey | 3746 + 7302 | — |
| 4 | bolt | robot | 4336 + 2572 | — |
| 5 | luna | astronaut | 5276 + 12616 | visor overlapping the helmet; gold visor read as hair → dark blue glass |
| 6 | kenji | panda | 4296 + 6062 | eyes under the patches; headband floating → fitted to the head |
| 7 | nova | racing driver | 3600 + 12390 | — |
| 8 | ruby | unicorn | 4162 + 11518 | stiff stacked mane → 6 locks following the skull |
| 9 | mamie | granny | 5516 + 8178 | — |
| 10 | brutus | bull | 3746 + 7394 | — |
| 11 | gedeon | dragon | 5170 + 6642 | wings like flat plates → 70 %, lighter green |

Not done: the review rounds by a fresh reviewer (batch mode, one final look per asset).
