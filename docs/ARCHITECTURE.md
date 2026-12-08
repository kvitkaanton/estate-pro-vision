# Architecture

## Principles

- **Pre-rendered, not real-time.** The aerial is a sequence of photoreal CGI frames from the studio's
  own pipeline (3ds Max + Corona). Quality equals our stills, it runs on any phone or kiosk, and
  hosting is a static folder. Real-time 3D (WebGL or Unreal Pixel Streaming) can be added later as
  another stage type without changing the data contract.
- **One engine, a folder per project.** Onboarding a client is data work, not development work.
- **Static by default.** No backend. Live availability comes from a CSV URL (a published Google
  Sheet or the developer's export). Enquiries go to email or a webhook (Make.com, CRM).

## Data flow

```
3ds Max scene
  ├─ 36 orbit cameras ─► Corona beauty pass ──► source/beauty/NNN.jpg ─┐
  └─ EPV_<id> layers ──► wire colour pass ───► source/masks/NNN.png ──┤
                                                source/id-map.json ───┤
                                                                       ▼
                                           tools/build_project.py
                                             ├─ frames/hi + frames/lo
                                             ├─ overlays.json  (per frame: SVG outline + label pin per id)
                                             └─ validation report (units vs buildings vs plans)
project.json + units.csv + plans/  ──────────────────────┐
                                                          ▼
                                  scripts/sync-project.mjs ─► public/projects/<id>/ ─► vite build ─► dist/
```

## Viewer

| Piece | Responsibility |
| --- | --- |
| `App.tsx` | Loads `project.json` and `overlays.json`, polls the unit schedule, owns UI state (view, floor plan, filters, layers, drawer, enquiry, favourites), deep links in the URL hash, keyboard, kiosk idle reset and attract mode. |
| `Stage.tsx` | Fits the frame to the free area next to the panel, preloads all low-res frames then high-res frames around the current one, drag to rotate with inertia, wheel and buttons to zoom, pan when zoomed. Draws hotspots as SVG paths (even-odd, non-scaling strokes) and labels with greedy collision avoidance. Filters darken everything except matching buildings through an SVG mask. |
| `Panels.tsx` | Home (phases, search), building (stacking plan by floor), unit card, amenity card. |
| `FloorPlan.tsx` | Floor plate image with unit polygons coloured by status; floor stepper. |
| `UnitsDrawer.tsx` | Sortable list of matching homes; saved homes with a side-by-side comparison. |
| `EnquiryModal.tsx` | Enquiry form: `demo`, `mailto` or `webhook` mode. |

State is plain React state in `App.tsx` shared through a context (`lib/context.ts`). Derived
indexes (by id, by building, stats per building) are memoised there.

### Picking

Hotspots are hit-tested by the browser (SVG `pointer-events: all`). A tap counts as a pick only if
the pointer moved less than 6 px, so dragging to rotate never selects a building.

### Frames

`frames/lo` (640 px) are all decoded at start, so rotation never waits for the network.
`frames/hi` are fetched around the current frame and swapped in when ready.

### Kiosk

`?kiosk` enlarges touch targets, hides share links, keeps favourites in memory only and, after
`kiosk.idleSeconds` without touch, resets filters and selection and slowly rotates the masterplan.
Run Chrome with `--kiosk "https://…/index.html?kiosk"`.

## Tools

- `build_project.py`: exact colour match by default (`--tolerance N` for anti-aliased passes),
  morphological close, contours with holes (`RETR_CCOMP`), holes under `--min-hole` px filled
  (trees in front of a plot), Douglas-Peucker simplification (`--epsilon`), label pin at the
  distance-transform maximum so it always sits inside the visible part.
- `make_id_colors.py`: stable colour per id (existing colours kept), 3ds Max script by layer name.
- `smoke_test.py`: Playwright + Chrome; clicks a building, opens a floor, a unit, filters, list,
  rotates, loads kiosk and a mobile deep link; fails on console errors.
