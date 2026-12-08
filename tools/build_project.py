#!/usr/bin/env python3
"""Estate Pro Vision project builder.

Turns the artist's render passes into what the viewer loads, and checks the unit schedule.

    python3 tools/build_project.py projects/<id>            build frames + overlays, then validate
    python3 tools/build_project.py projects/<id> --check    validate only (fast, use after a units.csv update)

Input (projects/<id>/source/):
    beauty/NNN.jpg|png   orbit frames, one per camera, in rotation order
    masks/NNN.png        Object ID pass from the same cameras (flat colours, no anti-aliasing)
    id-map.json          {"#RRGGBB": "<building or amenity id>", ...}

Output (projects/<id>/):
    frames/hi/NNN.jpg    display frames at masterplan.frameWidth
    frames/lo/NNN.jpg    640 px frames used while the user drags (fast rotation)
    overlays.json        per frame: SVG path of every visible object + a label pin inside it
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

LO_WIDTH = 640
STATUSES = {"available", "reserved", "sold", "unreleased"}


class Report:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def err(self, msg: str) -> None:
        self.errors.append(msg)

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)

    def print(self) -> None:
        for w in self.warnings:
            print(f"  WARN  {w}")
        for e in self.errors:
            print(f"  ERROR {e}")
        print(f"  {len(self.errors)} error(s), {len(self.warnings)} warning(s)")


def frame_files(folder: Path) -> list[Path]:
    return sorted(p for p in folder.iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png"))


# ---------------------------------------------------------------- frames
def build_frames(root: Path, cfg: dict) -> int:
    mp = cfg["masterplan"]
    src = frame_files(root / "source" / "beauty")
    hi_dir, lo_dir = root / "frames" / "hi", root / "frames" / "lo"
    hi_dir.mkdir(parents=True, exist_ok=True)
    lo_dir.mkdir(parents=True, exist_ok=True)
    W, H = mp["frameWidth"], mp["frameHeight"]
    for i, p in enumerate(src):
        im = Image.open(p).convert("RGB")
        if im.size != (W, H):
            im = im.resize((W, H), Image.LANCZOS)
        im.save(hi_dir / f"{i:03d}.jpg", quality=84, optimize=True, progressive=True)
        lo = im.resize((LO_WIDTH, round(H * LO_WIDTH / W)), Image.LANCZOS)
        lo.save(lo_dir / f"{i:03d}.jpg", quality=72, optimize=True, progressive=True)
    return len(src)


# ---------------------------------------------------------------- overlays
def hex_to_key(h: str) -> int:
    h = h.lstrip("#")
    return int(h[0:2], 16) << 16 | int(h[2:4], 16) << 8 | int(h[4:6], 16)


def contour_path(binary: np.ndarray, sx: float, sy: float, min_area: float, min_hole: float, eps: float) -> str:
    contours, hierarchy = cv2.findContours(binary, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    if hierarchy is None:
        return ""
    parts: list[str] = []
    for c, h in zip(contours, hierarchy[0]):
        is_hole = h[3] != -1
        area = cv2.contourArea(c)
        if area < (min_hole if is_hole else min_area):
            continue
        approx = cv2.approxPolyDP(c, eps, True).reshape(-1, 2)
        if len(approx) < 3:
            continue
        pts = [f"{round(x * sx)} {round(y * sy)}" for x, y in approx]
        parts.append("M" + "L".join(pts) + "Z")
    return "".join(parts)


def label_pin(binary: np.ndarray, sx: float, sy: float) -> list[int]:
    """Point deepest inside the visible region, so a label never sits on another object."""
    dist = cv2.distanceTransform(binary, cv2.DIST_L2, 5)
    y, x = np.unravel_index(int(np.argmax(dist)), dist.shape)
    return [round(x * sx), round(y * sy), int(binary.sum() // 255), round(float(dist[y, x]) * sx)]


def build_overlays(root: Path, cfg: dict, tolerance: int, min_area: float, min_hole: float, eps: float, rep: Report) -> dict:
    mp = cfg["masterplan"]
    id_map: dict[str, str] = json.loads((root / "source" / "id-map.json").read_text())
    masks = frame_files(root / "source" / "masks")
    W, H = mp["frameWidth"], mp["frameHeight"]
    frames = []
    seen: dict[str, int] = {oid: 0 for oid in id_map.values()}
    kernel = np.ones((3, 3), np.uint8)
    for p in masks:
        rgb = np.asarray(Image.open(p).convert("RGB")).astype(np.int32)
        mh, mw = rgb.shape[:2]
        sx, sy = W / mw, H / mh
        key = rgb[..., 0] << 16 | rgb[..., 1] << 8 | rgb[..., 2]
        shapes: dict[str, str] = {}
        pins: dict[str, list[int]] = {}
        for hexcol, oid in id_map.items():
            if tolerance == 0:
                binary = (key == hex_to_key(hexcol)).astype(np.uint8) * 255
            else:
                c = np.array([int(hexcol[i:i + 2], 16) for i in (1, 3, 5)])
                binary = (np.abs(rgb - c).max(axis=2) <= tolerance).astype(np.uint8) * 255
            if binary.sum() // 255 < min_area:
                continue
            binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel)
            path = contour_path(binary, sx, sy, min_area, min_hole, eps)
            if not path:
                continue
            shapes[oid] = path
            pins[oid] = label_pin(binary, sx, sy)
            seen[oid] += 1
        frames.append({"shapes": shapes, "pins": pins})

    n = len(masks)
    for oid, count in seen.items():
        if count == 0:
            rep.warn(f"{oid}: not visible in any mask frame (wrong colour in id-map.json?)")
        elif count < n * 0.25:
            rep.warn(f"{oid}: visible in only {count}/{n} frames")
    return {"version": 1, "width": W, "height": H, "frames": frames}


# ---------------------------------------------------------------- validation
def validate(root: Path, cfg: dict, rep: Report) -> None:
    mp = cfg["masterplan"]
    for key in ("id", "name", "currency", "masterplan", "buildings", "phases", "unitTypes", "availability"):
        if key not in cfg:
            rep.err(f"project.json: missing '{key}'")

    phases = {p["id"] for p in cfg.get("phases", [])}
    buildings = {b["id"]: b for b in cfg.get("buildings", [])}
    amenities = {a["id"] for a in cfg.get("amenities", [])}
    types = {t["id"] for t in cfg.get("unitTypes", [])}
    for b in buildings.values():
        if b.get("phase") not in phases:
            rep.err(f"building {b['id']}: unknown phase '{b.get('phase')}'")
        if b.get("kind") not in ("apartments", "villa"):
            rep.err(f"building {b['id']}: kind must be 'apartments' or 'villa'")

    idmap_path = root / "source" / "id-map.json"
    if idmap_path.exists():
        mapped = set(json.loads(idmap_path.read_text()).values())
        for oid in sorted(set(buildings) | amenities):
            if oid not in mapped:
                rep.warn(f"{oid}: has no mask colour, so it cannot be clicked on the masterplan")
        for oid in sorted(mapped - set(buildings) - amenities):
            rep.err(f"id-map.json: '{oid}' is not a building or amenity in project.json")

    ov_path = root / mp.get("overlays", "overlays.json")
    if ov_path.exists():
        ov = json.loads(ov_path.read_text())
        if len(ov["frames"]) != mp["frameCount"]:
            rep.err(f"overlays.json has {len(ov['frames'])} frames, project.json says frameCount={mp['frameCount']}")
    else:
        rep.err("overlays.json not built yet")
    for sub in ("hi", "lo"):
        d = root / "frames" / sub
        n = len(frame_files(d)) if d.exists() else 0
        if n != mp["frameCount"]:
            rep.err(f"frames/{sub}: {n} files, expected {mp['frameCount']}")

    units_path = root / cfg.get("availability", {}).get("url", "units.csv")
    if not units_path.exists():
        rep.warn(f"{units_path.name}: not found locally (fine if availability is a remote Google Sheets URL)")
        return
    seen_ids: set[str] = set()
    per_villa: dict[str, int] = {}
    with open(units_path, newline="", encoding="utf-8-sig") as fh:
        rows = list(csv.DictReader(fh))
    required = {"unit_id", "building", "type", "area", "price", "status"}
    missing = required - set(rows[0].keys() if rows else [])
    if missing:
        rep.err(f"units.csv: missing columns {sorted(missing)}")
        return
    for n, r in enumerate(rows, start=2):
        uid = r["unit_id"].strip()
        where = f"units.csv line {n} ({uid})"
        if uid in seen_ids:
            rep.err(f"{where}: duplicate unit_id")
        seen_ids.add(uid)
        b = buildings.get(r["building"].strip())
        if not b:
            rep.err(f"{where}: unknown building '{r['building']}'")
            continue
        if r["status"].strip().lower() not in STATUSES:
            rep.err(f"{where}: status '{r['status']}' must be one of {sorted(STATUSES)}")
        if r["type"].strip() not in types:
            rep.err(f"{where}: unknown unit type '{r['type']}'")
        for col in ("area", "price"):
            try:
                float(r[col])
            except ValueError:
                rep.err(f"{where}: {col} '{r[col]}' is not a number")
        if b["kind"] == "villa":
            per_villa[b["id"]] = per_villa.get(b["id"], 0) + 1
            continue
        try:
            floor = int(r.get("floor", ""))
        except ValueError:
            rep.err(f"{where}: floor '{r.get('floor')}' is not a whole number")
            continue
        if not 0 <= floor < b.get("floors", 0):
            rep.err(f"{where}: floor {floor} outside building {b['id']} (0..{b.get('floors', 0) - 1})")
        plate = next((p for p in b.get("plates", []) if p["floors"][0] <= floor <= p["floors"][1]), None)
        if not plate:
            rep.warn(f"{where}: no floor plate covers floor {floor}; the unit will show in the list but not on a plan")
        elif r.get("position", "").strip() not in plate["positions"]:
            rep.err(f"{where}: position '{r.get('position')}' not on the floor plate {plate['image']}")
    for vid, count in per_villa.items():
        if count != 1:
            rep.err(f"villa {vid}: {count} rows in units.csv, expected exactly 1")
    for b in buildings.values():
        if b["kind"] == "villa" and b["id"] not in per_villa:
            rep.warn(f"villa {b['id']}: no row in units.csv")
    print(f"  units: {len(rows)} rows checked")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("project", type=Path)
    ap.add_argument("--check", action="store_true", help="validate only, do not rebuild frames or overlays")
    ap.add_argument("--tolerance", type=int, default=0, help="per-channel colour tolerance for anti-aliased masks (0 = exact)")
    ap.add_argument("--min-area", type=float, default=40, help="ignore visible fragments smaller than this many pixels")
    ap.add_argument("--min-hole", type=float, default=180, help="fill holes (e.g. trees in front of a plot) smaller than this")
    ap.add_argument("--epsilon", type=float, default=1.1, help="outline simplification in pixels")
    a = ap.parse_args()

    root = a.project.resolve()
    cfg = json.loads((root / "project.json").read_text())
    rep = Report()
    print(f"Estate Pro Vision build: {cfg.get('name')} ({root.name})")
    if not a.check:
        n = build_frames(root, cfg)
        print(f"  frames: {n} written (hi {cfg['masterplan']['frameWidth']} px, lo {LO_WIDTH} px)")
        ov = build_overlays(root, cfg, a.tolerance, a.min_area, a.min_hole, a.epsilon, rep)
        out = root / cfg["masterplan"].get("overlays", "overlays.json")
        out.write_text(json.dumps(ov, separators=(",", ":")))
        print(f"  overlays: {len(ov['frames'])} frames, {out.stat().st_size // 1024} KB")
    validate(root, cfg, rep)
    rep.print()
    sys.exit(1 if rep.errors else 0)


if __name__ == "__main__":
    main()
