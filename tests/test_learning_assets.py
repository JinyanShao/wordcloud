import json
import unittest
from pathlib import Path

from scripts.runtime_graph import ROOT, load_runtime


class LearningAssetsTest(unittest.TestCase):
    def test_lexicon_meta_buckets_align_with_runtime(self):
        nodes = {row[0]: row for row in load_runtime()["nodes"]}
        meta_dir = ROOT / "learning" / "meta"
        self.assertTrue(meta_dir.is_dir())
        total = 0
        for bucket in range(64):
            path = meta_dir / f"{bucket}.json"
            self.assertTrue(path.is_file(), f"missing {path}")
            data = json.loads(path.read_text(encoding="utf-8"))
            for nid_str, payload in data.items():
                nid = int(nid_str)
                self.assertIn(nid, nodes)
                self.assertEqual(nid % 64, bucket)
                self.assertIsInstance(payload, list)
                self.assertEqual(len(payload), 3)
                self.assertIn(payload[1], {"", "m", "f", "e"})
                self.assertIsInstance(payload[2], list)
            total += len(data)
        self.assertGreater(total, 9000)

    def test_frontend_learning_modules_present(self):
        for rel in (
            "learning/study-store.mjs",
            "learning/study.mjs",
            "learning/reader.mjs",
            "learning/vendor/ts-fsrs.mjs",
            "learning/contexts.json",
        ):
            self.assertTrue((ROOT / rel).is_file(), f"missing {rel}")


if __name__ == "__main__":
    unittest.main()
