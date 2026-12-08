# Estate Pro Vision

Interactive masterplan and unit selector by Visense Studio. One engine, many client projects: each
development is a folder in `projects/` (renders, unit schedule, configuration), and the same viewer
code serves all of them.

Buyers rotate a photoreal aerial of the community, pick a phase, building, plot or amenity, filter
homes by bedrooms, price and area, open a floor plan and a unit card with its plan, price and live
availability, and send an enquiry. The same build runs on the developer's website and, with
`?kiosk`, on a touchscreen in the sales gallery.

## How it works

1. **3D**: the artist renders an orbit of the masterplan in 3ds Max + Corona: 36 cameras, 10 degrees
   apart. Two passes per camera: the beauty frame and a flat wire colour (Object ID) pass.
2. **Build**: `tools/build_project.py` turns the ID pass into clickable outlines for every
   building, villa plot and amenity in every frame, sizes the frames and checks the unit schedule.
   This replaces hand-drawing hotspots frame by frame.
3. **Data**: the developer's unit schedule is a CSV (`units.csv`) or a Google Sheets
   "Publish to web" CSV link, polled every minute, so the sales team updates availability in a sheet.
4. **Viewer**: a static web app (React + TypeScript + Vite). No server, no database: host it anywhere.

## Quick start

```bash
npm install
pip install -r requirements.txt          # tools only: numpy, opencv, pillow, playwright
npm run dev                              # http://localhost:5173 opens the demo project
npm run build                            # dist/ ready to upload
npm run smoke                            # headless browser test of dist/ with screenshots
```

Open another project with `?p=<id>`; build a single-client bundle with `PROJECT=<id> npm run build`.

## Repository

| Path | What it is |
| --- | --- |
| `src/` | Viewer. Generic: nothing project-specific lives here. |
| `projects/<id>/` | One client project: `project.json`, `units.csv`, `frames/`, `overlays.json`, `plans/`. |
| `projects/<id>/source/` | Artist inputs: `beauty/`, `masks/`, `id-map.json`. Not shipped in builds. |
| `tools/build_project.py` | Frames + overlays + validation for a project. |
| `tools/make_id_colors.py` | Creates `id-map.json` and the 3ds Max script that applies the ID colours. |
| `tools/demo-scene/` | Generates the fictional "Palm Grove" demo (procedural scene, units, plans). |
| `tools/smoke_test.py` | Headless browser test of a build. |
| `docs/` | Architecture, data schema, new-project checklist, roadmap. |

## Documents

- [docs/NEW-PROJECT.md](docs/NEW-PROJECT.md): opening a client project, step by step, with the render spec for artists
- [docs/DATA-SCHEMA.md](docs/DATA-SCHEMA.md): every field of `project.json`, `units.csv` and `overlays.json`
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the viewer and tools fit together
- [docs/ROADMAP.md](docs/ROADMAP.md): what comes next

The demo project uses invented data. Palm Grove, its buildings and prices do not exist.
