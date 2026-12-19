"""Regression tests enforcing Chinese gloss completeness and cleanliness."""

from __future__ import annotations

import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from runtime_graph import load_runtime  # noqa: E402

FORBIDDEN_SUBSTRINGS = ("傻叉", "傻X", "挡琅", "挡郎")


class GlossAccuracyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.runtime = load_runtime()
        cls.nodes = cls.runtime["nodes"]
        cls.nodes_by_id = {str(row[0]): row for row in cls.nodes}

        lsc_text = (ROOT / "learner-sense-content.js").read_text(encoding="utf-8")
        lsc_payload = json.loads(lsc_text[lsc_text.index("{") : lsc_text.rindex("}") + 1])
        cls.lsc = {str(r["lexeme_id"]): r for r in lsc_payload["records"]}

        override_payload = json.loads((ROOT / "learning" / "gloss-overrides.json").read_text(encoding="utf-8"))
        cls.overrides = override_payload["overrides"]

    def effective_gloss(self, row: list) -> str:
        nid = str(row[0])
        if nid in self.lsc and self.lsc[nid].get("gloss_zh_short"):
            return self.lsc[nid]["gloss_zh_short"]
        if nid in self.overrides and self.overrides[nid].get("zh"):
            return self.overrides[nid]["zh"]
        return row[4] or ""

    def test_override_ids_match_runtime_words(self) -> None:
        for nid, entry in self.overrides.items():
            self.assertIn(nid, self.nodes_by_id, f"Unknown override lexeme id: {nid}")
            runtime_word = self.nodes_by_id[nid][1]
            self.assertEqual(
                entry["word"],
                runtime_word,
                f"Override id {nid} word mismatch: {entry['word']} != {runtime_word}",
            )
            self.assertTrue(entry["zh"].strip(), f"Empty override gloss for {nid}")

    def test_zero_missing_glosses_for_all_a1_to_b2_words(self) -> None:
        missing = []
        for row in self.nodes:
            level = row[3]
            if level in ("A1", "A2", "B1", "B2") and not self.effective_gloss(row).strip():
                missing.append((row[0], row[1], row[2], level))
        self.assertEqual(missing, [], f"Missing A1-B2 glosses: {missing[:10]}")

    def test_no_profanity_or_corrupted_strings_surface(self) -> None:
        leaked = []
        for row in self.nodes:
            nid = str(row[0])
            primary = self.effective_gloss(row)
            override = self.overrides.get(nid, {})
            secondary = "" if override.get("suppressRaw") else (row[4] or "")
            combined = primary + " " + secondary
            for bad in FORBIDDEN_SUBSTRINGS:
                if bad in combined:
                    leaked.append((nid, row[1], bad, combined))
        self.assertEqual(leaked, [], f"Forbidden strings leaked: {leaked}")

    def test_key_a1_and_b1_words_have_accurate_modern_chinese(self) -> None:
        expected = {
            "4590": "借",
            "5438": "疯狂",
            "2305": "狗",
            "13559": "葡萄酒",
            "8013": "海",
            "5314": "花",
            "5569": "兄弟",
            "5203": "火",
            "4038": "开始",
            "12565": "姐妹",
        }
        for nid, token in expected.items():
            gloss = self.effective_gloss(self.nodes_by_id[nid])
            self.assertIn(token, gloss, f"{nid} expected '{token}' in '{gloss}'")

    def test_core_relations_integrity_and_bilingual_depth(self) -> None:
        core_path = ROOT / "learning" / "core-relations.json"
        payload = json.loads(core_path.read_text(encoding="utf-8"))
        valid_rel = {"syn", "ant", "compare", "drift", "trap", "cause", "fam"}
        cjk_re = re.compile(r"[\u4e00-\u9fff]")
        seen_pairs = set()
        aller_edges = 0
        self.assertEqual(len(payload["relations"]), 218)
        for rel in payload["relations"]:
            a, b = str(rel["a"]), str(rel["b"])
            self.assertIn(a, self.nodes_by_id, f"Missing core relation endpoint {a}")
            self.assertIn(b, self.nodes_by_id, f"Missing core relation endpoint {b}")
            self.assertNotEqual(a, b)
            self.assertIn(rel["relation"], valid_rel)
            self.assertTrue(rel["label"].strip())
            self.assertTrue(rel["explanation"].strip())
            self.assertNotEqual(rel["explanation"].strip(), rel["label"].strip(), f"Stub explanation for {a}<->{b}")
            self.assertTrue(rel.get("label_fr", "").strip(), f"Missing label_fr for {a}<->{b}")
            self.assertTrue(rel.get("explanation_fr", "").strip(), f"Missing explanation_fr for {a}<->{b}")
            self.assertIsNone(cjk_re.search(rel["label_fr"]), f"CJK leaked into label_fr: {rel['label_fr']}")
            self.assertIsNone(cjk_re.search(rel["explanation_fr"]), f"CJK leaked into explanation_fr: {rel['explanation_fr']}")
            key = (min(a, b), max(a, b), rel["relation"])
            self.assertNotIn(key, seen_pairs, f"Duplicate core relation {key}")
            seen_pairs.add(key)
            if "406" in (a, b):
                aller_edges += 1
        self.assertGreaterEqual(aller_edges, 5, "aller (406) must have rich core relations")
        for a, b in payload["suppressEdges"]:
            self.assertIn(str(a), self.nodes_by_id)
            self.assertIn(str(b), self.nodes_by_id)

        insights = payload.get("familyInsights", [])
        self.assertEqual(len(insights), 28)
        for item in insights:
            self.assertIn(str(item["a"]), self.nodes_by_id)
            self.assertIn(str(item["b"]), self.nodes_by_id)
            self.assertIn(item["alignment"], {"transparent", "shifted", "opaque"})
            self.assertTrue(item["note_zh"].strip())
            self.assertTrue(item["note_fr"].strip())
            self.assertIsNone(cjk_re.search(item["note_fr"]), f"CJK leaked into insight note_fr: {item['note_fr']}")

    def test_french_usage_notes_parity_and_cleanliness(self) -> None:
        cjk_re = re.compile(r"[\u4e00-\u9fff]")
        missing_lsc_fr = []
        for rec in self.lsc.values():
            if rec.get("usage_note_zh"):
                note_fr = rec.get("usage_note_fr") or ""
                if not note_fr.strip() or cjk_re.search(note_fr):
                    missing_lsc_fr.append(rec["stable_lexeme_key"])
        self.assertEqual(missing_lsc_fr, [], f"Invalid/missing usage_note_fr: {missing_lsc_fr}")

        contexts = json.loads((ROOT / "learning" / "contexts.json").read_text(encoding="utf-8"))
        missing_ctx_fr = []
        for nid, rows in contexts.items():
            for idx, row in enumerate(rows):
                if row.get("note"):
                    note_fr = row.get("note_fr") or ""
                    if not note_fr.strip() or cjk_re.search(note_fr):
                        missing_ctx_fr.append((nid, idx))
        self.assertEqual(missing_ctx_fr, [], f"Invalid/missing context note_fr: {missing_ctx_fr}")

    def test_no_rare_cjk_ext_a_or_corrupted_archaic_glosses(self) -> None:
        ext_a_re = re.compile(r"[\u3400-\u4dbf]")
        bad = []
        for row in self.nodes:
            if row[11] == "excluded":
                continue
            eff = self.effective_gloss(row)
            if eff and ext_a_re.search(eff):
                bad.append((row[0], row[1], row[3], eff))
        self.assertEqual(bad, [], f"Rare CJK Ext-A characters in effective glosses: {bad}")

        expected = {
            "6230": "恐惧",
            "8164": "混合",
            "13501": "惹恼",
            "11059": "呼吸",
            "453": "随机",
            "467": "雄心",
            "2344": "极好",
            "749": "彩虹",
            "11951": "沉默",
            "12615": "严肃",
            "9932": "陶工",
            "4876": "欣快",
            "8671": "涂黑",
            "9060": "侮辱",
            "9367": "铺路",
            "13210": "调皮",
            "13800": "睁大",
            "14038": "支持",
        }
        for nid, token in expected.items():
            gloss = self.effective_gloss(self.nodes_by_id[nid])
            self.assertIn(token, gloss, f"{nid} expected '{token}' in '{gloss}'")

    def test_lexicon_meta_gender_and_plural_tags_clean(self) -> None:
        meta = {}
        for slot in range(64):
            meta_path = ROOT / "learning" / "meta" / f"{slot}.json"
            if meta_path.exists():
                meta.update(json.loads(meta_path.read_text(encoding="utf-8")))
        self.assertEqual(len(meta), 9058)
        expected_genres = {
            "749": "m",    # arc-en-ciel
            "7647": "m",   # légume
            "1077": "m",   # automne
            "1241": "f",   # banane
            "5457": "f",   # fourmilière
            "12271": "f",  # station-service
            "11697": "e",  # sans-abri
        }
        for nid, genre in expected_genres.items():
            self.assertEqual(meta[nid][1], genre, f"Unexpected genre for {nid}")
        bad_f_plurals = [
            (nid, form)
            for nid, entry in meta.items()
            if self.nodes_by_id[nid][2] == "NOM" and entry[1] == "f"
            for form in entry[2]
            if "阳性" in form[1]
        ]
        self.assertEqual(bad_f_plurals, [], f"Feminine nouns with masculine form tags: {bad_f_plurals}")


if __name__ == "__main__":
    unittest.main()
