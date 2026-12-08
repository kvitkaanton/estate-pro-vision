# Opening a client project

The service page promises 6 to 10 weeks after the 3D model is approved. The engine exists to bring
the internal time well under that: track the real hours on the first two projects and set the
internal target from them.

## 1. Inputs from the client

- Unit schedule in the `units.csv` format (docs/DATA-SCHEMA.md). Send them the header row.
- Floor plates per building (PDF or DWG) and unit type plans.
- Phase names and release status, amenity list.
- Brand: accent colour, wordmark or logo.
- Where enquiries go: an email address or a webhook (Make.com scenario, CRM endpoint).
- Hosting: their domain (we hand over `dist/`) or Visense hosting (12 months included).

## 2. Set up the folder

```bash
mkdir -p projects/<id>/source/{beauty,masks} projects/<id>/plans
cp projects/demo/project.json projects/<id>/project.json   # then edit: names, phases, buildings, brand
python3 tools/make_id_colors.py projects/<id>              # source/id-map.json + source/assign_id_colors.ms
```

Use short, stable ids: `B01` for buildings, `V001` for villas, `T01` for townhouses, plain words for
amenities (`pool`, `school`). The ids join the 3D layers, the masks, `project.json` and `units.csv`.

## 3. Render spec for the 3D team

**Cameras**
- 36 cameras on one circle around the site centre, 10 degrees apart, same height, same target,
  same focal length. Camera 000 is the hero angle; numbering goes clockwise seen from above.
- 16:9, 2560 × 1440 (or 1920 × 1080). Leave a margin of context around the site: the viewer crops
  the frame to fit the screen next to the side panel.
- Record the bearing of north in camera 000 for `masterplan.northAtFrame0`.

**Beauty pass**: final Corona render, consistent exposure and sun across all 36 frames. Save as
`source/beauty/000.jpg` … `035.jpg`.

**ID pass**
- Put each clickable object on a layer `EPV_<id>`: the whole building, or for villas the house
  plus its plot (garden, paving), so the plot is clickable too.
- Run `source/assign_id_colors.ms` (Scripting > Run Script). Everything else becomes black.
- Add the Corona `CMasking_WireColor` render element and save it as PNG:
  `source/masks/000.png` … `035.png`, same cameras, same resolution.
- Vegetation, street furniture and context stay black so they hide what they cover.
- If edges come out anti-aliased, build with `--tolerance 8`.

## 4. Floor plates

For each plate image, draw one closed shape per unit position (Figma or Illustrator) and copy the
path data into `buildings[].plates[].positions`, keyed by the `position` code used in `units.csv`.
Keep the image and the paths in the same pixel space (`width`, `height`).

## 5. Build, check, review

```bash
python3 tools/build_project.py projects/<id>     # frames, overlays and the validation report
npm run dev                                       # http://localhost:5173/?p=<id>
PROJECT=<id> npm run build && npm run smoke
```

Fix every ERROR. Read every WARN: an object visible in only a few frames is usually a missing layer
or a wrong colour. Then share the prototype link for the client's review round.

## 6. Launch

- Upload `dist/` to the client's domain or Visense hosting.
- Sales gallery: Chrome in kiosk mode on `index.html?kiosk`, screen at 1920 × 1080 or larger.
- If availability is a Google Sheet, hand the sales team the sheet and a one-page guide:
  change the `status` cell, the masterplan updates within a minute.
