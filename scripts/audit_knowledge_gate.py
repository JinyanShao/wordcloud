#!/usr/bin/env python3
"""Multi-layer linguistic and pedagogical knowledge quality gate for Wordcloud."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from runtime_graph import load_runtime  # noqa: E402

CJK_RE = re.compile(r"[\u4e00-\u9fff]")
EXT_A_RE = re.compile(r"[\u3400-\u4dbf]")
FORBIDDEN_GLOSS_PAIRS = {
    ("intelligent", "ADJ"): ("妙趣",),
    ("antique", "ADJ"): ("积弊",),
    ("alignement", "NOM"): ("盯住",),
    ("ancrage", "NOM"): ("盯住",),
    ("phonétique", "ADJ"): ("自然拼读", "自然发音"),
    ("lire", "NOM"): ("念书", "播报"),
    ("francophone", "ADJ"): ("法语国家",),
    ("francophone", "NOM"): ("法语国家",),
    ("agacer", "VER"): ("缠绕",),
    ("parvis", "NOM"): ("天井",),
    ("ange", "NOM"): ("兴高采烈",),
}

FORBIDDEN_GALAXY_ASSIGNMENTS = {
    "leg": {("lire", "NOM")},
    "press": {("pressentir", "VER"), ("pressentiment", "NOM")},
    "pos": {("pause", "NOM")},
    "port": {
        ("port", "NOM"),
        ("porte", "NOM"),
        ("portail", "NOM"),
        ("passeport", "NOM"),
        ("aéroport", "NOM"),
        ("opportun", "ADJ"),
        ("opportunité", "NOM"),
        ("importuner", "VER"),
        ("comporte", "NOM"),
    },
    "ten": {("attention", "NOM"), ("intention", "NOM"), ("prétention", "NOM"), ("tendre", "VER")},
    "vid": {("diviser", "VER"), ("division", "NOM")},
}

SHIFTED_MENT_ADVERBS = {
    "actuellement",
    "justement",
    "carrément",
    "forcément",
    "décidément",
    "sensiblement",
    "pratiquement",
    "proprement",
    "singulièrement",
    "présentement",
    "dernièrement",
    "chèrement",
}


def load_default_bundle(enforce_zero_untracked_missing: bool = True) -> dict:
    rt = load_runtime()
    nodes = {
        str(r[0]): {
            "id": str(r[0]),
            "word": r[1],
            "pos": r[2],
            "level": r[3] or "unrated",
            "raw_gloss": r[4] or "",
            "freq": r[9],
            "status": r[11],
        }
        for r in rt["nodes"]
    }
    lsc_text = (ROOT / "learner-sense-content.js").read_text(encoding="utf-8")
    lsc = {
        str(r["lexeme_id"]): r
        for r in json.loads(lsc_text[lsc_text.index("{") : lsc_text.rindex("}") + 1])["records"]
    }
    overrides = json.loads((ROOT / "learning" / "gloss-overrides.json").read_text(encoding="utf-8"))["overrides"]
    pending_path = ROOT / "learning" / "pending-verification.json"
    pending = (
        json.loads(pending_path.read_text(encoding="utf-8")).get("entries", {})
        if pending_path.exists()
        else {}
    )
    core_relations = json.loads((ROOT / "learning" / "core-relations.json").read_text(encoding="utf-8"))

    # Load galaxy and pattern evaluations from live ESM modules via bun
    js_probe = subprocess.check_output(
        [
            "bun",
            "-e",
            """
            import fs from 'fs';
            import { buildRootGalaxies } from './learning/root-galaxies.mjs';
            import { ALL_PATTERN_RULES, patternNodeIdsForRule } from './learning/patterns.mjs';
            const g = new Function(fs.readFileSync('graph-core.js','utf8') + '\\nreturn { GRAPH_NODES, GRAPH_OFFICIAL_EDGES };')();
            const nodes = g.GRAPH_NODES.map(r => ({ id: String(r[0]), word: r[1], pos: r[2], level: r[3], gloss: r[4], freq: r[9], status: r[11] }));
            const nodeById = new Map(nodes.map(n => [n.id, n]));
            const core = JSON.parse(fs.readFileSync('learning/core-relations.json','utf8'));
            const rg = buildRootGalaxies(nodes);
            const galaxies = {};
            for (const gal of rg.galaxies) {
              galaxies[gal.id] = gal.members.map(m => ({ id: m.id, word: m.word, pos: m.pos }));
            }
            const sup = new Set((core.suppressEdges||[]).map(([a,b]) => [String(a),String(b)].sort().join('|')));
            const edges = [
              ...g.GRAPH_OFFICIAL_EDGES.map(r => ({ a: String(r[0]), b: String(r[1]), relation: r[2], subtype: r[4], direction: r[5], label: r[6] }))
                .filter(e => !sup.has([e.a, e.b].sort().join('|'))),
              ...(core.relations||[]).map(r => ({ a: String(r.a), b: String(r.b), relation: r.relation, subtype: r.subtype||'core_curated', direction: r.direction||'', label: r.label||'' }))
            ];
            const mentIds = Array.from(patternNodeIdsForRule('suffix:-ment-adv', { edges, nodeById, familyInsights: core.familyInsights }));
            const mentWords = mentIds.map(id => nodeById.get(String(id))?.word).filter(Boolean);
            const rulePairs = {};
            for (const rule of ALL_PATTERN_RULES) {
              if (rule.isPitfallList) continue;
              const matched = [];
              for (const e of edges) {
                const p = String(e.direction||'').split('->');
                if (p.length === 2 && nodeById.has(p[0]) && nodeById.has(p[1])) {
                  const f = nodeById.get(p[0]), t = nodeById.get(p[1]);
                  if (rule.matchEdge(e, f, t)) matched.push({ from: f.word, fromPos: f.pos, to: t.word, toPos: t.pos });
                }
              }
              rulePairs[rule.id] = matched;
            }
            console.log(JSON.stringify({ galaxies, mentWords, rulePairs }));
            """,
        ],
        cwd=ROOT,
        text=True,
    )
    esm_state = json.loads(js_probe)

    return {
        "nodes": nodes,
        "lsc": lsc,
        "overrides": overrides,
        "pending": pending,
        "core_relations": core_relations,
        "galaxies": esm_state["galaxies"],
        "ment_words": set(esm_state["mentWords"]),
        "rule_pairs": esm_state["rulePairs"],
        "enforce_zero_untracked_missing": enforce_zero_untracked_missing,
    }


def validate_knowledge_bundle(bundle: dict) -> list[str]:
    errors: list[str] = []
    nodes = bundle["nodes"]
    lsc = bundle["lsc"]
    overrides = bundle["overrides"]
    pending = bundle["pending"]
    core = bundle["core_relations"]

    # 1. Core relations linguistic invariants
    seen_pairs: set[tuple[str, str]] = set()
    for idx, rel in enumerate(core.get("relations", [])):
        aid, bid = str(rel["a"]), str(rel["b"])
        rtype = rel["relation"]
        if aid not in nodes or bid not in nodes:
            errors.append(f"core_relations[{idx}] unknown endpoint: {aid}, {bid}")
            continue
        na, nb = nodes[aid], nodes[bid]
        pair = tuple(sorted((aid, bid)))
        if pair in seen_pairs:
            errors.append(f"core_relations[{idx}] duplicate pair: {na['word']} <-> {nb['word']}")
        seen_pairs.add(pair)
        if rtype in ("syn", "ant") and na["pos"] != nb["pos"]:
            errors.append(
                f"core_relations[{idx}] cross-POS {rtype}: {na['word']}({na['pos']}) vs {nb['word']}({nb['pos']})"
            )
        if rtype == "fam" and {na["pos"], nb["pos"]} == {"ADJ", "ADV"} and not rel.get("direction"):
            errors.append(f"core_relations[{idx}] missing direction on ADJ->ADV fam: {na['word']}/{nb['word']}")
        for fr_field in ("label_fr", "explanation_fr"):
            val = rel.get(fr_field) or ""
            if not val.strip() or CJK_RE.search(val):
                errors.append(f"core_relations[{idx}] invalid or CJK-polluted {fr_field}")

    sup_typed = {
        (min(str(a), str(b)), max(str(a), str(b)), r)
        for a, b, r in core.get("suppressTypedEdges", [])
    }
    if ("3749", "9249", "syn") not in sup_typed:
        errors.append("False editorial synonym edge dire(3749)<->parler(9249) must be suppressed in suppressTypedEdges")

    # 2. Root galaxies etymological & homograph invariants
    for gid, forbidden_set in FORBIDDEN_GALAXY_ASSIGNMENTS.items():
        members = bundle.get("galaxies", {}).get(gid, [])
        for m in members:
            if (m["word"], m["pos"]) in forbidden_set:
                errors.append(f"root_galaxy[{gid}] contains etymological false positive: {m['word']}({m['pos']})")

    # 3. Pattern rules POS & semantic-drift invariants
    rule_pairs = bundle.get("rule_pairs", {})
    for rid in ("suffix:-ion", "suffix:-ment-nom", "suffix:-age"):
        for p in rule_pairs.get(rid, []):
            if p["fromPos"] != "VER" or p["toPos"] != "NOM":
                errors.append(f"pattern[{rid}] POS violation: {p['from']}({p['fromPos']})->{p['to']}({p['toPos']})")
    for p in rule_pairs.get("suffix:-able", []):
        if p["fromPos"] != "VER" or p["toPos"] != "ADJ":
            errors.append(f"pattern[suffix:-able] POS violation: {p['from']}({p['fromPos']})->{p['to']}({p['toPos']})")
    for p in rule_pairs.get("suffix:-ité", []):
        if p["fromPos"] != "ADJ" or p["toPos"] != "NOM":
            errors.append(f"pattern[suffix:-ité] POS violation: {p['from']}({p['fromPos']})->{p['to']}({p['toPos']})")

    for shifted_adv in SHIFTED_MENT_ADVERBS:
        if shifted_adv in bundle.get("ment_words", set()):
            errors.append(f"pattern[suffix:-ment-adv] leaked semantic-drift adverb: {shifted_adv}")

    # 4. Overrides, LSC, and full lexicon gloss governance
    for nid, entry in overrides.items():
        if nid not in nodes:
            errors.append(f"gloss_overrides[{nid}] unknown lexeme id")
            continue
        if entry.get("word") != nodes[nid]["word"]:
            errors.append(f"gloss_overrides[{nid}] word mismatch: {entry.get('word')} != {nodes[nid]['word']}")
        if entry.get("pending"):
            if nid not in pending:
                errors.append(f"gloss_overrides[{nid}] marked pending without pending-verification.json record")
        elif not (entry.get("zh") or "").strip():
            errors.append(f"gloss_overrides[{nid}] has empty zh without pending=True")

    for nid, p_entry in pending.items():
        if nid not in nodes:
            errors.append(f"pending_verification[{nid}] unknown lexeme id")
            continue
        if not (p_entry.get("reason") or "").strip():
            errors.append(f"pending_verification[{nid}] missing linguistic reason")

    for nid, n in nodes.items():
        if n["status"] == "excluded":
            continue
        is_pending = nid in pending or bool(overrides.get(nid, {}).get("pending"))
        eff = (
            lsc.get(nid, {}).get("gloss_zh_short")
            or ("" if is_pending else overrides.get(nid, {}).get("zh"))
            or ("" if is_pending else n["raw_gloss"])
            or ""
        ).strip()

        if not eff:
            if bundle.get("enforce_zero_untracked_missing", True) and not is_pending:
                errors.append(f"untracked_missing_gloss: id={nid} {n['word']}({n['pos']},{n['level']})")
            continue

        if EXT_A_RE.search(eff):
            errors.append(f"rare_cjk_ext_a_gloss: id={nid} {n['word']} -> {eff}")

        bad_tokens = FORBIDDEN_GLOSS_PAIRS.get((n["word"], n["pos"]), ())
        for tok in bad_tokens:
            if tok in eff:
                errors.append(f"known_wrong_gloss: id={nid} {n['word']}({n['pos']}) contains '{tok}' in '{eff}'")

    return errors


def main() -> None:
    enforce_all = "--allow-untracked-missing" not in sys.argv
    bundle = load_default_bundle(enforce_zero_untracked_missing=enforce_all)
    errors = validate_knowledge_bundle(bundle)
    if errors:
        for err in errors[:50]:
            print(f"ERROR: {err}", file=sys.stderr)
        print(f"Total knowledge gate errors: {len(errors)}", file=sys.stderr)
        raise SystemExit(1)
    print(
        json.dumps(
            {
                "ok": True,
                "nodes": len(bundle["nodes"]),
                "lsc": len(bundle["lsc"]),
                "overrides": len(bundle["overrides"]),
                "pending_verification": len(bundle["pending"]),
                "galaxies": len(bundle["galaxies"]),
            }
        )
    )


if __name__ == "__main__":
    main()
