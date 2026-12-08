#!/usr/bin/env python3
"""Render the demo orbit: beauty frames + ID masks, via headless Chrome (WebGL/SwiftShader).

Usage: python3 tools/demo-scene/render.py [--frames 36] [--only 0,9]
Outputs projects/demo/source/beauty/NNN.jpg and projects/demo/source/masks/NNN.png
"""
from __future__ import annotations

import argparse
import base64
import functools
import http.server
import os
import shutil
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "projects" / "demo" / "source"


def serve(port: int) -> http.server.ThreadingHTTPServer:
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    handler.log_message = lambda *a, **k: None  # type: ignore[assignment]
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def chrome_path() -> str | None:
    for c in ("google-chrome", "chromium", "chromium-browser"):
        p = shutil.which(c)
        if p:
            return p
    return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", type=int, default=36)
    ap.add_argument("--only", default="")
    ap.add_argument("--port", type=int, default=8765)
    a = ap.parse_args()
    (SRC / "beauty").mkdir(parents=True, exist_ok=True)
    (SRC / "masks").mkdir(parents=True, exist_ok=True)
    httpd = serve(a.port)
    todo = [int(x) for x in a.only.split(",")] if a.only else list(range(a.frames))
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=chrome_path(),
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
        )
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        page.on("console", lambda m: print("[page]", m.text) if m.type in ("error", "warning") else None)
        page.goto(f"http://127.0.0.1:{a.port}/tools/demo-scene/scene.html")
        page.wait_for_function("window.ready === true || window.renderError", timeout=120_000)
        err = page.evaluate("window.renderError || ''")
        if err:
            raise SystemExit(f"scene error: {err}")
        for i in todo:
            t = time.time()
            res = page.evaluate(f"window.renderFrame({i}, {a.frames})")
            (SRC / "beauty" / f"{i:03d}.jpg").write_bytes(base64.b64decode(res["beauty"].split(",", 1)[1]))
            (SRC / "masks" / f"{i:03d}.png").write_bytes(base64.b64decode(res["mask"].split(",", 1)[1]))
            print(f"frame {i:03d} {time.time() - t:.1f}s", flush=True)
        browser.close()
    httpd.shutdown()


if __name__ == "__main__":
    os.environ.setdefault("PW_TEST_SCREENSHOT_NO_FONTS_READY", "1")
    main()
