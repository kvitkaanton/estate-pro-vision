# CLAUDE.md

Estate Pro Vision: Visense Studio's interactive masterplan and unit selector engine.
Read README.md first, then docs/ARCHITECTURE.md before changing the viewer.

## Working with the team

- Talk to the team in Russian unless asked otherwise. Code, comments, docs and UI copy: British English.
- No long dashes (em or en) in UI copy; use "to", "·" or a full stop.
- Ask before adding a runtime dependency. The viewer is deliberately small (React + papaparse).

## Golden rules

1. **The viewer is generic.** Nothing client-specific in `src/`. A new client need is either a
   `project.json` option (documented in docs/DATA-SCHEMA.md) or a feature every project can use.
2. **The data contract is `src/lib/types.ts`.** Change it together with docs/DATA-SCHEMA.md,
   `tools/build_project.py` validation and the demo generator, in the same commit.
3. **Never hand-edit generated files**: `projects/*/overlays.json`, `projects/*/frames/`,
   `public/projects/`, `dist/`. Regenerate them with the tools.
4. **Masks are the source of truth for hotspots.** If an outline is wrong, fix the mask or
   `id-map.json` and rebuild; do not patch paths.
5. Client project folders can hold confidential material (prices, plans). Do not paste their
   content into issues or public places.

## Commands

```bash
npm run dev                                   # viewer with the demo project
npm run build                                 # sync projects, type-check, build dist/
npm run smoke                                 # after any viewer change: headless test + screenshots in /tmp/epv-shots
python3 tools/build_project.py projects/<id>          # after new renders or masks
python3 tools/build_project.py projects/<id> --check  # after a units.csv or project.json change
python3 tools/make_id_colors.py projects/<id>         # new project: id-map.json + 3ds Max script
npm run demo:make && npm run demo:render && python3 tools/build_project.py projects/demo   # rebuild demo
```

Definition of done for a viewer change: `npm run build` passes, `npm run smoke` passes, and you have
looked at the screenshots (desktop, kiosk, mobile).

## Layout

- `src/App.tsx`: state, navigation, deep links, kiosk idle reset.
- `src/components/Stage.tsx`: orbit frames, drag/inertia, zoom, SVG hotspots, labels.
- `src/components/Panels.tsx`: home (phases, filters), building (stacking plan), unit card, amenity.
- `src/components/FloorPlan.tsx`, `UnitsDrawer.tsx`, `EnquiryModal.tsx`.
- `src/lib/`: types, data loading and polling, filters and stats, browser helpers.
- `tools/`: Python build pipeline and tests.
