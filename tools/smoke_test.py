#!/usr/bin/env python3
"""Smoke test of a built viewer (dist/) in headless Chrome, with screenshots.

    npm run build && python3 tools/smoke_test.py [--out /tmp/epv-shots]

Checks: page loads without console errors, a building can be picked on the masterplan,
the stacking plan, floor plan, unit card, filters, list drawer, kiosk and mobile layouts render.
Exit code 1 on any failed check.
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import shutil
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):  # noqa: D401
        pass


def serve(port: int):
    h = functools.partial(Quiet, directory=str(ROOT / "dist"))
    s = http.server.ThreadingHTTPServer(("127.0.0.1", port), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="/tmp/epv-shots")
    ap.add_argument("--port", type=int, default=8790)
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    srv = serve(a.port)
    url = f"http://127.0.0.1:{a.port}/index.html"
    failures: list[str] = []
    errors: list[str] = []

    def check(cond: bool, msg: str) -> None:
        print(("  ok    " if cond else "  FAIL  ") + msg)
        if not cond:
            failures.append(msg)

    exe = shutil.which("google-chrome") or shutil.which("chromium")
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=exe, args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        page = b.new_page(viewport={"width": 1440, "height": 900})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        page.wait_for_selector(".stage .overlay path", timeout=20000)
        page.wait_for_timeout(2500)
        page.screenshot(path=str(out / "01-home.png"))
        check(page.locator(".overlay path").count() > 20, "masterplan shapes rendered")

        # pick an apartment building by clicking the centre of its label pin
        project = json.loads((ROOT / "dist/projects/demo/project.json").read_text())
        overlays = json.loads((ROOT / "dist/projects/demo/overlays.json").read_text())
        fr = overlays["frames"][project["masterplan"]["startFrame"]]
        target = max((k for k in fr["pins"] if k.startswith("B")), key=lambda k: fr["pins"][k][2])
        box = page.locator(".stage-inner").bounding_box()
        x, y = fr["pins"][target][:2]
        page.mouse.click(box["x"] + x / overlays["width"] * box["width"], box["y"] + y / overlays["height"] * box["height"])
        page.wait_for_timeout(400)
        check(page.locator(".stack-row").count() > 3, f"building {target} opens with a stacking plan")
        page.screenshot(path=str(out / "02-building.png"))

        page.locator(".stack-floor").nth(2).click()
        page.wait_for_timeout(500)
        check(page.locator(".plate-unit").count() >= 2, "floor plan shows units")
        page.screenshot(path=str(out / "03-floorplan.png"))

        page.locator(".plate-row").first.click()
        page.wait_for_timeout(400)
        check(page.locator(".price").count() == 1, "unit card opens from the floor plan")
        page.screenshot(path=str(out / "04-unit.png"))

        # filters
        page.locator(".plate .icon-btn, .sheet-tools .icon-btn").last.click()
        page.locator(".crumb").first.click()
        page.wait_for_timeout(300)
        page.locator(".chip-round", has_text="4").click()
        page.locator(".switch").click()
        page.wait_for_timeout(500)
        check(page.locator("mask#epv-spot path").count() > 0, "filters spotlight matching buildings")
        page.screenshot(path=str(out / "05-filters.png"))

        page.locator(".btn", has_text="Show list").click()
        page.wait_for_timeout(400)
        rows = page.locator(".units-table tbody tr").count()
        check(rows > 0, f"list drawer shows {rows} matching homes")
        page.screenshot(path=str(out / "06-list.png"))
        page.locator(".units-table tbody tr").first.click()
        page.wait_for_timeout(500)
        check(page.locator(".status-pill").count() == 1, "villa card opens from the list")
        page.screenshot(path=str(out / "07-villa.png"))

        # rotate by dragging
        page.locator(".drawer .icon-btn[aria-label='Close list']").click() if page.locator(".drawer").count() else None
        before = page.locator(".frame-hi").get_attribute("src")
        cx, cy = box["x"] + box["width"] * 0.7, box["y"] + box["height"] * 0.5
        page.mouse.move(cx, cy)
        page.mouse.down()
        for i in range(12):
            page.mouse.move(cx - i * 20, cy)
        page.mouse.up()
        page.wait_for_timeout(1200)
        check(page.locator(".frame-hi").get_attribute("src") != before, "dragging rotates the masterplan")
        page.screenshot(path=str(out / "08-rotated.png"))

        # kiosk and mobile
        k = b.new_page(viewport={"width": 1920, "height": 1080})
        k.goto(url.replace("index.html", "index.html?kiosk"))
        k.wait_for_selector(".is-kiosk .overlay path", timeout=20000)
        k.wait_for_timeout(2000)
        k.screenshot(path=str(out / "09-kiosk.png"))
        check(k.locator(".is-kiosk").count() == 1, "kiosk mode loads")

        m = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        m.goto(url + "#u=B05-0703")
        m.wait_for_selector(".overlay path", timeout=20000)
        m.wait_for_timeout(2000)
        m.screenshot(path=str(out / "10-mobile-deeplink.png"))
        check(m.locator(".price").count() == 1, "deep link opens a unit on mobile")
        b.close()
    srv.shutdown()

    real_errors = [e for e in errors if "favicon" not in e]
    check(not real_errors, f"no console errors ({len(real_errors)})")
    for e in real_errors[:10]:
        print("     ", e)
    print(f"screenshots: {out}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
