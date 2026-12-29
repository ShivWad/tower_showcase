# House from floor plans, and the Halden tower demo

A start page and two models that share one three.js stage:

- `/` (`index.html`): choose the tower or the house. Its pictures in `src/landing/` are captures of the two models, so retake them if a model changes noticeably.
- `/house` (`house.html`): a two-level house built from `floor_plans/main_floor.jpg` and `floor_plans/lower_floor.jpg` (code in `src/house/`). The drawings are copyrighted and not in this repository.
- `/tower` (`tower.html`): the original tower demo, described below.

## The house

`src/house/plan.js` holds the traced plan in the images' own pixels (16.67 px per foot, the scale that reproduces the printed room sizes): walls, openings, door swings, rooms and every furniture symbol. To correct something, read its pixel position off the drawing and edit it there.

**From the plans:** wall positions, openings, windows, door swings, stair runs, fixtures, furniture, porch posts, piers and garden walls. **Assumed, because the plans don't show it:** ceiling and sill heights (`HEIGHTS`), roof shape and pitch, chimney, exterior finishes, the slope of the ground, planting, paving, rugs, plants and lamps.

| What | Where |
|---|---|
| Walls, doors, windows, stair, roof | `src/house/build.js` |
| Furniture and fittings | `src/house/pieces.js` |
| Textures and materials | `src/house/materials.js` |
| Ground, paving, trees | `src/house/site.js` |

# Halden: interactive tower demo

Pitch demo of a "choose your floor" residential tower. Everything is rendered live in three.js from geometry and data; there is no pre-rendered video. **All building, layout and price data is synthetic.**

```bash
pnpm install
pnpm dev         # http://localhost:5173, then /tower or /house
pnpm build       # static site in dist/, host anywhere that serves tower.html at /tower (GitHub Pages does)
```

## What it does

1. **Tower:** a sales-gallery style scale model. Hover a level (in 3D or in the list) to light it and see its details.
2. **Level:** click a level. The floors above lift off, the facade is cut down to sill height, and the camera settles over that floor's plan.
3. **Room:** click a room (on the plan, its label or the sheet list). The camera moves to it and the sheet shows its size and features, with previous/next links.
4. **Enquire:** a form drawer, prefilled with the current level. It sends nothing in this demo.

Esc steps back one level, and so does the Back button at the bottom.

## Swapping in a real project

| What | Where |
|---|---|
| Name, levels, status, prices, residence types | `src/data/building.json` |
| Floor layouts: rooms as rectangles in metres, door gaps, furniture blocks | `src/data/layouts.json` |
| Tower massing: floor heights, footprint, facade fins, roof | `src/tower.js` |
| Colours and type | `src/style.css` (`:root`) and `PALETTE` in `src/stage.js` |

- Every level points at a residence **type**, and a type points at a **layout**, so 3 layouts cover all 11 residential floors. Add a layout for each distinct plan.
- Interior walls are worked out from the room rectangles. Shared edges become walls, and doors are gaps listed in `doors`. Layout `B` is layout `A` mirrored with two rooms renamed (`mirrorOf` / `rename`).
- **Real building:** if the client supplies a 3D model (GLB), load it in place of `buildTower` and keep one mesh group per floor. The lift-away and cutaway logic (`stageLevels`, `applyLook` in `src/main.js` and `src/tower.js`) works per level group.
