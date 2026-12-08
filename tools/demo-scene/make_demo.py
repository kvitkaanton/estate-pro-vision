#!/usr/bin/env python3
"""Generate the fictional "Palm Grove" demo project.

Writes into projects/demo/:
  source/layout.json   scene description used by scene.html to render frames and ID masks
  source/id-map.json   mask colour -> object id (the same file an artist exports from 3ds Max)
  project.json         engine configuration
  units.csv            unit schedule (what a developer's sales team would supply)
  plans/*.svg          typical floor plans and unit type plans

Everything is deterministic (fixed seed) so the demo can be regenerated identically.
"""
from __future__ import annotations

import colorsys
import csv
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "projects" / "demo"
SRC = OUT / "source"
PLANS = OUT / "plans"
rng = random.Random(2026)

FLOOR_H = 3.5

# ---------------------------------------------------------------- layout
phases = [
    {"id": "P1", "name": "Grove Residences", "status": "selling", "color": "#3FA7A0",
     "description": "Six mid-rise residential buildings around a private pool garden."},
    {"id": "P2", "name": "Palm Villas", "status": "selling", "color": "#D9A441",
     "description": "Fifty-two 4 and 5 bedroom villas with private gardens."},
    {"id": "P3", "name": "Lagoon Towers", "status": "coming-soon", "color": "#8C7BD1",
     "description": "Two landmark towers on the lagoon. Registration of interest is open."},
]

apartment_blocks = [
    # id, name, centre x, centre z, floors (incl. ground), rotation (deg)
    ("B01", "Building 1", -175, -190, 9, 0),
    ("B02", "Building 2", -95, -190, 11, 0),
    ("B03", "Building 3", -15, -190, 9, 0),
    ("B04", "Building 4", -175, -55, 10, 0),
    ("B05", "Building 5", -95, -55, 12, 0),
    ("B06", "Building 6", -15, -55, 10, 0),
]
BLOCK_W, BLOCK_D = 52.0, 20.0

towers = [("L1", "Lagoon Tower 1", 125, -195, 24), ("L2", "Lagoon Tower 2", 200, -45, 20)]

amenities = [
    {"id": "clubhouse", "name": "Clubhouse", "category": "leisure",
     "description": "Residents' lounge, gym and kids' club.", "box": [-110, -122, 26, 14, 5.5]},
    {"id": "pool", "name": "Pool garden", "category": "leisure",
     "description": "25 m lap pool and sun deck.", "box": [-45, -122, 30, 12, 0.3]},
    {"id": "park", "name": "Central park and lagoon", "category": "park",
     "description": "Lagoon, jogging loop and shaded lawns.", "lagoon": [155, -112, 40]},
    {"id": "school", "name": "International school", "category": "education",
     "description": "Nursery to Grade 12 campus.", "box": [-178, 70, 60, 34, 10]},
    {"id": "retail", "name": "Retail promenade", "category": "retail",
     "description": "Supermarket, cafes and daily services.", "box": [-178, 160, 70, 20, 7]},
]

# Villas: four rows of 13 plots in the southern half (x from -110 to 224)
villas = []
row_z = [(43, 1), (75, -1), (127, 1), (159, -1)]  # plot centre z, facing (+1 faces north road)
PLOT_W, PLOT_D = 25.0, 31.0
vid = 1
for r, (z, facing) in enumerate(row_z):
    for c in range(13):
        x = -95 + c * PLOT_W + PLOT_W / 2
        corner = c in (0, 12)
        five = corner or (c % 4 == 2)
        villas.append({"id": f"V{vid:02d}", "x": x, "z": z, "facing": facing,
                       "type": "V5" if five else "V4", "row": r, "col": c})
        vid += 1

roads = [
    # x, z, width(x), depth(z)
    (0, -232, 480, 16), (0, 232, 480, 16), (-232, 0, 16, 480), (232, 0, 16, 480),  # ring
    (0, 15, 464, 14),       # east-west spine
    (80, -112, 14, 240),    # north-south spine (north half)
    (37, 101, 290, 10),     # villa street 1
    (37, 185, 290, 10),     # villa street 2
    (-108, 101, 10, 168),   # west villa edge street
]

# ---------------------------------------------------------------- ID colours
clickable = [b[0] for b in apartment_blocks] + [t[0] for t in towers] + [v["id"] for v in villas] + [a["id"] for a in amenities]
id_map: dict[str, str] = {}
used = set()
for i, oid in enumerate(clickable):
    h = (i * 0.61803398875) % 1.0
    s = 0.55 + 0.4 * ((i * 7) % 5) / 4
    v = 0.55 + 0.45 * ((i * 3) % 4) / 3
    r, g, b = (round(c * 255) for c in colorsys.hsv_to_rgb(h, s, v))
    while (r, g, b) in used or (r, g, b) == (0, 0, 0):
        b = (b + 17) % 256
    used.add((r, g, b))
    id_map[f"#{r:02X}{g:02X}{b:02X}"] = oid

layout = {
    "floorHeight": FLOOR_H,
    "apartments": [{"id": b[0], "x": b[2], "z": b[3], "w": BLOCK_W, "d": BLOCK_D, "floors": b[4], "rot": b[5]} for b in apartment_blocks],
    "towers": [{"id": t[0], "x": t[2], "z": t[3], "w": 34, "d": 34, "floors": t[4]} for t in towers],
    "villas": [{**v, "w": PLOT_W, "d": PLOT_D} for v in villas],
    "amenities": amenities,
    "roads": [{"x": r[0], "z": r[1], "w": r[2], "d": r[3]} for r in roads],
    "idColors": {v: k for k, v in id_map.items()},
    "seed": 2026,
}

# ---------------------------------------------------------------- unit schedule
TYPICAL = [  # position, type, x0, x1, row (n = north / s = south) on a 52 x 20 m plate
    ("01", "3BR", 0, 19, "n"), ("02", "1BR", 19, 30, "n"), ("03", "2BR", 36, 52, "n"),
    ("04", "2BR", 0, 16, "s"), ("05", "1BR", 16, 30, "s"), ("06", "2BR", 36, 52, "s"),
]
PENT = [("A", "PH", 0, 30, "ns"), ("B", "PH", 36, 52, "ns")]
DEPTH = 9.0

unit_types = [
    {"id": "1BR", "label": "1 bedroom apartment", "bedrooms": 1, "plan": "plans/type-1BR.svg"},
    {"id": "2BR", "label": "2 bedroom apartment", "bedrooms": 2, "plan": "plans/type-2BR.svg"},
    {"id": "3BR", "label": "3 bedroom apartment", "bedrooms": 3, "plan": "plans/type-3BR.svg"},
    {"id": "PH", "label": "4 bedroom penthouse", "bedrooms": 4, "plan": "plans/type-PH.svg"},
    {"id": "V4", "label": "4 bedroom villa", "bedrooms": 4, "plan": "plans/type-V4.svg"},
    {"id": "V5", "label": "5 bedroom villa", "bedrooms": 5, "plan": "plans/type-V5.svg"},
]

rows = []
for bid, _name, x, z, floors, _ in apartment_blocks:
    top = floors - 1
    lagoon_side = x > -60  # eastern blocks see the pool garden and lagoon
    for f in range(1, floors):
        plate = PENT if f == top else TYPICAL
        for pos, utype, x0, x1, side in plate:
            depth = DEPTH * (2 if side == "ns" else 1) - (2 if side == "ns" else 0)
            area = round((x1 - x0) * depth * 0.92)
            base = 17500 if utype != "PH" else 21000
            price = area * base * (1 + 0.015 * f) * (1.06 if lagoon_side else 1.0)
            price = int(round(price / 5000) * 5000)
            sold_bias = 0.55 if bid in ("B01", "B02", "B04") else 0.35
            roll = rng.random()
            status = "sold" if roll < sold_bias else ("reserved" if roll < sold_bias + 0.12 else "available")
            view = "Pool garden" if side in ("s", "ns") and z < -100 else ("Lagoon" if lagoon_side else "Community")
            rows.append({
                "unit_id": f"{bid}-{f:02d}{pos}", "building": bid, "floor": f, "position": pos,
                "type": utype, "bedrooms": 4 if utype == "PH" else int(utype[0]), "area": area, "plot_area": "",
                "price": price, "status": status, "view": view,
                "orientation": "North" if side == "n" else ("South" if side == "s" else "Dual aspect"),
            })

for v in villas:
    five = v["type"] == "V5"
    area = 410 if five else 320
    plot = 760 if five else 650
    price = (6_450_000 if five else 4_850_000) + (180_000 if v["row"] in (1, 2) else 0) + rng.randint(0, 8) * 25_000
    roll = rng.random()
    status = "sold" if roll < 0.40 else ("reserved" if roll < 0.52 else "available")
    rows.append({
        "unit_id": v["id"], "building": v["id"], "floor": "", "position": "", "type": v["type"],
        "bedrooms": 5 if five else 4, "area": area, "plot_area": plot, "price": price, "status": status,
        "view": "Park" if v["row"] == 3 else "Community", "orientation": "North" if v["facing"] == 1 else "South",
    })

# ---------------------------------------------------------------- floor plan SVGs (1 m = 20 px)
S = 20
PAD = 40


def plate_svg(plate, title: str) -> tuple[str, dict[str, str]]:
    W, H = int(BLOCK_W * S + PAD * 2), int(BLOCK_D * S + PAD * 2)
    positions: dict[str, str] = {}
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">',
             '<rect width="100%" height="100%" fill="#F7F5F1"/>',
             f'<rect x="{PAD}" y="{PAD}" width="{BLOCK_W*S}" height="{BLOCK_D*S}" fill="#FFFFFF" stroke="#2B2B2B" stroke-width="6"/>']
    # corridor and core
    cy0, cy1 = PAD + DEPTH * S, PAD + (BLOCK_D - DEPTH) * S
    parts.append(f'<rect x="{PAD}" y="{cy0}" width="{BLOCK_W*S}" height="{cy1-cy0}" fill="#ECE8E1"/>')
    parts.append(f'<rect x="{PAD+30*S}" y="{PAD}" width="{6*S}" height="{BLOCK_D*S}" fill="#D9D4CB" stroke="#2B2B2B" stroke-width="3"/>')
    parts.append(f'<text x="{PAD+33*S}" y="{PAD+BLOCK_D*S/2+5}" font-family="Helvetica,Arial" font-size="15" text-anchor="middle" fill="#6B665E">CORE</text>')
    for pos, utype, x0, x1, side in plate:
        if side == "n":
            y0, y1 = PAD, cy0
        elif side == "s":
            y0, y1 = cy1, PAD + BLOCK_D * S
        else:
            y0, y1 = PAD, PAD + BLOCK_D * S
        px0, px1 = PAD + x0 * S, PAD + x1 * S
        parts.append(f'<rect x="{px0}" y="{y0}" width="{px1-px0}" height="{y1-y0}" fill="none" stroke="#2B2B2B" stroke-width="4"/>')
        # simple interior hints: a balcony strip on the facade and two partition lines
        by = y0 if side in ("n", "ns") else y1 - 1.6 * S
        parts.append(f'<rect x="{px0+8}" y="{by}" width="{px1-px0-16}" height="{1.6*S}" fill="#E7EEF2" stroke="#9AAAB4" stroke-width="2"/>')
        mid = (px0 + px1) / 2
        parts.append(f'<line x1="{mid}" y1="{y0+1.6*S if side!="s" else y0}" x2="{mid}" y2="{(y0+y1)/2}" stroke="#8D877E" stroke-width="2"/>')
        positions[pos] = f"M{px0} {y0}H{px1}V{y1}H{px0}Z"
    parts.append(f'<text x="{PAD}" y="{PAD-14}" font-family="Helvetica,Arial" font-size="18" fill="#2B2B2B">{title}</text>')
    parts.append('<g transform="translate(%d %d)"><circle r="16" fill="none" stroke="#2B2B2B" stroke-width="2"/><path d="M0 -13 L5 4 L0 0 L-5 4Z" fill="#2B2B2B"/><text y="-20" font-family="Helvetica,Arial" font-size="13" text-anchor="middle">N</text></g>' % (W - PAD - 10, 26))
    parts.append("</svg>")
    return "\n".join(parts), positions


def type_plan(utype: str) -> str:
    """Schematic unit plan used on the unit card (a real project uses the architect's plan)."""
    rooms = {
        "1BR": [("Living / dining", 0, 0, 6, 5), ("Kitchen", 6, 0, 3, 3), ("Bath", 6, 3, 3, 2), ("Bedroom", 0, 5, 5, 4), ("Wardrobe", 5, 5, 4, 4)],
        "2BR": [("Living / dining", 0, 0, 7, 5), ("Kitchen", 7, 0, 4, 3), ("Bath", 7, 3, 4, 2), ("Bedroom 1", 0, 5, 5, 4), ("Bedroom 2", 5, 5, 6, 4)],
        "3BR": [("Living / dining", 0, 0, 8, 5), ("Kitchen", 8, 0, 4, 3), ("Bath", 8, 3, 4, 2), ("Bedroom 1", 0, 5, 5, 4), ("Bedroom 2", 5, 5, 4, 4), ("Bedroom 3", 9, 5, 3, 4), ("Maid", 12, 0, 2, 3)],
        "PH": [("Living", 0, 0, 9, 6), ("Dining", 9, 0, 5, 6), ("Kitchen", 14, 0, 4, 4), ("Master suite", 0, 6, 7, 6), ("Bedroom 2", 7, 6, 4, 6), ("Bedroom 3", 11, 6, 4, 6), ("Bedroom 4", 15, 6, 3, 6), ("Terrace", 0, 12, 18, 3)],
        "V4": [("Majlis", 0, 0, 6, 5), ("Living", 6, 0, 7, 5), ("Kitchen", 13, 0, 4, 5), ("Bedroom 1", 0, 5, 5, 5), ("Bedroom 2", 5, 5, 4, 5), ("Bedroom 3", 9, 5, 4, 5), ("Bedroom 4", 13, 5, 4, 5), ("Garden", 0, 10, 17, 4)],
        "V5": [("Majlis", 0, 0, 7, 5), ("Living", 7, 0, 8, 5), ("Kitchen", 15, 0, 4, 5), ("Bedroom 1", 0, 5, 5, 5), ("Bedroom 2", 5, 5, 4, 5), ("Bedroom 3", 9, 5, 4, 5), ("Bedroom 4", 13, 5, 3, 5), ("Bedroom 5", 16, 5, 3, 5), ("Garden", 0, 10, 19, 4)],
    }[utype]
    s = 34
    w = max(r[1] + r[3] for r in rooms) * s + 60
    h = max(r[2] + r[4] for r in rooms) * s + 60
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><rect width="100%" height="100%" fill="#FFFFFF"/>']
    for name, x, y, rw, rh in rooms:
        fill = "#E8F0E4" if name in ("Garden", "Terrace") else "#FAF8F4"
        out.append(f'<rect x="{30+x*s}" y="{30+y*s}" width="{rw*s}" height="{rh*s}" fill="{fill}" stroke="#2B2B2B" stroke-width="3"/>')
        out.append(f'<text x="{30+(x+rw/2)*s}" y="{30+(y+rh/2)*s+5}" font-family="Helvetica,Arial" font-size="14" text-anchor="middle" fill="#3A3A3A">{name}</text>')
    out.append("</svg>")
    return "\n".join(out)


def main() -> None:
    SRC.mkdir(parents=True, exist_ok=True)
    PLANS.mkdir(parents=True, exist_ok=True)
    (SRC / "layout.json").write_text(json.dumps(layout, indent=1))
    (SRC / "id-map.json").write_text(json.dumps(id_map, indent=1))

    typical_svg, typical_pos = plate_svg(TYPICAL, "Typical floor")
    pent_svg, pent_pos = plate_svg(PENT, "Penthouse floor")
    (PLANS / "plate-typical.svg").write_text(typical_svg)
    (PLANS / "plate-penthouse.svg").write_text(pent_svg)
    for t in unit_types:
        (PLANS / f"type-{t['id']}.svg").write_text(type_plan(t["id"]))
    pw, ph = int(BLOCK_W * S + PAD * 2), int(BLOCK_D * S + PAD * 2)

    buildings = []
    for bid, name, *_rest in apartment_blocks:
        floors = _rest[2]
        buildings.append({
            "id": bid, "name": name, "phase": "P1", "kind": "apartments", "floors": floors,
            "floorLabels": {"0": "G"},
            "plates": [
                {"floors": [1, floors - 2], "image": "plans/plate-typical.svg", "width": pw, "height": ph, "positions": typical_pos},
                {"floors": [floors - 1, floors - 1], "image": "plans/plate-penthouse.svg", "width": pw, "height": ph, "positions": pent_pos},
            ],
        })
    for tid, name, *_ in towers:
        buildings.append({"id": tid, "name": name, "phase": "P3", "kind": "apartments", "floors": _[2], "plates": []})
    for v in villas:
        buildings.append({"id": v["id"], "name": f"Villa {v['id'][1:]}", "phase": "P2", "kind": "villa"})

    project = {
        "schemaVersion": 1,
        "id": "demo",
        "name": "Palm Grove",
        "tagline": "A demo community by Visense Studio",
        "developer": "Demo Developments",
        "demo": True,
        "currency": "AED",
        "areaUnit": "sqm",
        "locale": "en-GB",
        "brand": {"accent": "#C8A46A", "logoText": "PALM GROVE"},
        "masterplan": {
            "frameCount": 36,
            "frameWidth": 1920,
            "frameHeight": 1080,
            "hi": "frames/hi/{i}.jpg",
            "lo": "frames/lo/{i}.jpg",
            "startFrame": 4,
            "pixelsPerFrame": 14,
            "overlays": "overlays.json",
            "northAtFrame0": 45,
        },
        "phases": phases,
        "buildings": buildings,
        "amenities": [{k: a[k] for k in ("id", "name", "category", "description")} for a in amenities],
        "unitTypes": unit_types,
        "availability": {"url": "units.csv", "pollSeconds": 60},
        "enquiry": {"mode": "demo"},
        "kiosk": {"idleSeconds": 90},
    }
    (OUT / "project.json").write_text(json.dumps(project, indent=2))

    with open(OUT / "units.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

    print(f"buildings={len(buildings)} units={len(rows)} ids={len(id_map)}")


if __name__ == "__main__":
    main()
