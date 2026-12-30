#!/usr/bin/env python3
"""Assemble a clean, runtime-only static site bundle into dist/."""

from __future__ import annotations

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

RUNTIME_FILES = (
    "index.html",
    "lang-init.js",
    "app.js",
    "styles.css",
    "graph-core.js",
    "graph-core.json",
    "graph-details.json",
    "learner-content.js",
    "learner-sense-content.js",
    "manifest.webmanifest",
    "sw.js",
    "LICENSE",
    "NOTICE.md",
)

RUNTIME_DIRS = (
    "graph-senses",
    "learning",
    "icons",
)


def main() -> None:
    if DIST.exists():
        shutil.rmtree(DIST)
    (DIST / "data").mkdir(parents=True, exist_ok=True)

    for rel in RUNTIME_FILES:
        src = ROOT / rel
        if not src.is_file():
            raise SystemExit(f"Missing required runtime file: {rel}")
        shutil.copy2(src, DIST / rel)

    shutil.copy2(ROOT / "data" / "build-summary.json", DIST / "data" / "build-summary.json")

    for rel in RUNTIME_DIRS:
        shutil.copytree(ROOT / rel, DIST / rel)

    (DIST / ".nojekyll").touch()
    print(f"Built clean static runtime into {DIST}")


if __name__ == "__main__":
    main()
