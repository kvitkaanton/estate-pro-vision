# Data schema (schemaVersion 1)

The TypeScript source of truth is `src/lib/types.ts`. `tools/build_project.py --check` validates a
project against the rules below.

## project.json

| Field | Type | Notes |
| --- | --- | --- |
| `schemaVersion` | `1` | |
| `id` | string | Folder name under `projects/`. |
| `name`, `tagline`, `developer` | string | Shown in the panel and page title. |
| `demo` | boolean | Shows a "Demo data" badge. |
| `currency` | ISO 4217 | `AED`, `SAR`, `USD`, `GBP` … |
| `areaUnit` | `sqm` \| `sqft` | |
| `locale` | BCP 47 | Number and date format, e.g. `en-GB`. |
| `brand.accent` | hex | Client accent colour; the only brand colour the UI needs. |
| `brand.logoText` | string | Wordmark in the top bar. |
| `brand.credit` | boolean | `false` hides "Estate Pro Vision by Visense Studio". |
| `masterplan.frameCount` | int | Orbit frames, usually 36. |
| `masterplan.frameWidth`, `frameHeight` | int | Display size of `frames/hi`. |
| `masterplan.hi`, `lo` | pattern | `frames/hi/{i}.jpg`; `{i}` becomes `000`, `001` … |
| `masterplan.startFrame` | int | Frame shown first. |
| `masterplan.pixelsPerFrame` | int | Drag distance per frame (default 14). |
| `masterplan.overlays` | path | Generated `overlays.json`. |
| `masterplan.northAtFrame0` | degrees | Compass bearing of north on screen in frame 0, clockwise. Frames advance clockwise by 360/frameCount. |
| `phases[]` | `{id, name, status, color, description}` | `status`: `selling`, `coming-soon`, `sold-out`. |
| `buildings[]` | see below | Every clickable building or villa plot. |
| `amenities[]` | `{id, name, category, description}` | `category` picks the icon: `leisure`, `park`, `education`, `retail`, `health`, `mosque`, `transport`. |
| `unitTypes[]` | `{id, label, bedrooms, plan}` | `plan`: image shown on the unit card. |
| `availability.url` | path or URL | `units.csv` or a published Google Sheets CSV link. |
| `availability.pollSeconds` | int | Refresh interval; `0` disables polling. |
| `enquiry.mode` | `demo` \| `mailto` \| `webhook` | `mailto` needs `to`; `webhook` needs `url` (JSON POST). |
| `kiosk.idleSeconds` | int | Kiosk reset delay. |

### buildings[]

| Field | Notes |
| --- | --- |
| `id` | Must match a value in `source/id-map.json` to be clickable. |
| `name`, `phase` | |
| `kind` | `apartments` (floors and units) or `villa` (exactly one unit row with the same building id). |
| `floors` | Apartments: number of floors including ground (floor 0). |
| `floorLabels` | Optional display names, e.g. `{"0": "G", "21": "PH"}`. |
| `plates[]` | Floor plates: `{floors: [from, to], image, width, height, positions}`. `positions` maps the `position` code in `units.csv` to an SVG path in the plate image's pixel space. |

## units.csv

One row per home. Header names are fixed; extra columns are ignored.

| Column | Required | Notes |
| --- | --- | --- |
| `unit_id` | yes | Unique. Shown to buyers. |
| `building` | yes | A `buildings[].id`. |
| `floor` | apartments | Integer, 0 = ground. Empty for villas. |
| `position` | apartments | Key in the floor plate's `positions`. |
| `type` | yes | A `unitTypes[].id`. |
| `bedrooms` | yes | Integer. 5 and above group as "5+". |
| `area` | yes | Built-up area in `areaUnit`. |
| `plot_area` | villas | Optional. |
| `price` | yes | Number in `currency`, no symbols. |
| `status` | yes | `available`, `reserved`, `sold`, `unreleased`. |
| `view`, `orientation` | no | Free text, shown on the card. |

For Google Sheets: keep this header row, then File > Share > Publish to web > the sheet > CSV, and
put that link in `availability.url`.

## overlays.json (generated)

```json
{ "version": 1, "width": 1920, "height": 1080,
  "frames": [ { "shapes": { "B01": "M10 20L30 20L30 40Z…" },
                "pins":   { "B01": [x, y, visibleAreaPx, freeRadiusPx] } } ] }
```

Paths use frame pixel coordinates and the even-odd fill rule (holes are subpaths).

## source/id-map.json

`{"#RRGGBB": "<id>"}`: the flat colour of each object in the mask pass. Black is background and
occluders (trees, context buildings).
