"""Unit and fault-injection regression tests for the multi-layer knowledge quality gate."""

from __future__ import annotations

import copy
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from audit_knowledge_gate import load_default_bundle, validate_knowledge_bundle  # noqa: E402


class KnowledgeGateFaultInjectionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.base_bundle = load_default_bundle(enforce_zero_untracked_missing=False)

    def test_clean_structural_layers_pass_baseline(self) -> None:
        errors = validate_knowledge_bundle(self.base_bundle)
        self.assertEqual(errors, [], f"Baseline structural/linguistic gate errors: {errors[:10]}")

    def test_detects_injected_cross_pos_antonym_and_duplicate_pair(self) -> None:
        mutated = copy.deepcopy(self.base_bundle)
        # Re-inject the historical bug: long(7527 NOM) <-> court(3274 ADJ) as 'ant'
        mutated["core_relations"]["relations"].append(
            {
                "a": 7527,
                "b": 3274,
                "relation": "ant",
                "label": "长 vs 短",
                "label_fr": "Long vs court",
                "explanation": "错误词性反义注入测试",
                "explanation_fr": "Test d’injection de faute POS",
            }
        )
        errors = validate_knowledge_bundle(mutated)
        self.assertTrue(any("cross-POS ant" in e for e in errors), errors)

    def test_detects_injected_homograph_root_galaxy_pollution(self) -> None:
        mutated = copy.deepcopy(self.base_bundle)
        # Re-inject lire(NOM) currency into legere galaxy and pressentir into premere galaxy
        mutated["galaxies"]["leg"].append({"id": "7462", "word": "lire", "pos": "NOM"})
        mutated["galaxies"]["press"].append({"id": "10100", "word": "pressentir", "pos": "VER"})
        errors = validate_knowledge_bundle(mutated)
        self.assertTrue(any("root_galaxy[leg]" in e and "lire(NOM)" in e for e in errors), errors)
        self.assertTrue(any("root_galaxy[press]" in e and "pressentir(VER)" in e for e in errors), errors)

    def test_detects_injected_pattern_pos_and_semantic_drift_leak(self) -> None:
        mutated = copy.deepcopy(self.base_bundle)
        mutated["rule_pairs"]["suffix:-age"].append(
            {"from": "feuille", "fromPos": "NOM", "to": "feuillage", "toPos": "NOM"}
        )
        mutated["ment_words"].add("actuellement")
        errors = validate_knowledge_bundle(mutated)
        self.assertTrue(any("pattern[suffix:-age] POS violation" in e for e in errors), errors)
        self.assertTrue(any("leaked semantic-drift adverb: actuellement" in e for e in errors), errors)

    def test_detects_injected_corrupted_cfdict_gloss_and_untracked_missing_gloss(self) -> None:
        mutated = copy.deepcopy(self.base_bundle)
        # Inject wrong CFDICT gloss '积弊' on antique (634)
        mutated["overrides"]["634"] = {"word": "antique", "zh": "积弊", "suppressRaw": True}
        errors = validate_knowledge_bundle(mutated)
        self.assertTrue(any("known_wrong_gloss" in e and "antique" in e for e in errors), errors)

        # Enforce zero untracked missing glosses when a node has neither gloss nor pending record
        mutated2 = copy.deepcopy(self.base_bundle)
        mutated2["enforce_zero_untracked_missing"] = True
        mutated2["nodes"]["999999"] = {
            "id": "999999",
            "word": "mot_inconnu",
            "pos": "NOM",
            "level": "B2",
            "raw_gloss": "",
            "freq": 1.0,
            "status": "eligible",
        }
        errors2 = validate_knowledge_bundle(mutated2)
        self.assertTrue(any("untracked_missing_gloss: id=999999" in e for e in errors2), errors2)


if __name__ == "__main__":
    unittest.main()
