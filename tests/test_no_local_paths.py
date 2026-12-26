import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FORBIDDEN = ("/Users/", ".gemini/", "antigravity/brain/")


class TestNoLocalPaths(unittest.TestCase):
    def test_tracked_docs_and_scripts_have_no_local_paths(self):
        out = subprocess.check_output(
            ["git", "ls-files", "docs", "scripts"],
            cwd=ROOT,
            text=True,
        )
        hits = []
        for rel in out.splitlines():
            p = ROOT / rel
            if not p.is_file() or p.suffix not in {".md", ".py", ".mjs", ".js", ".sh", ".example", ".plist", ".yml", ".yaml"}:
                continue
            text = p.read_text(encoding="utf-8", errors="ignore")
            for idx, line in enumerate(text.splitlines(), 1):
                if any(token in line for token in FORBIDDEN):
                    hits.append(f"{rel}:{idx}")
        self.assertEqual(hits, [], f"Local absolute paths leaked in tracked files: {hits}")


if __name__ == "__main__":
    unittest.main()
