# wordcloud data pipeline

The browser starts with `graph-core.json`, then loads `graph-details.json` after first paint for official relations and the remaining layout links, and loads hashed JSON from `graph-senses/` when a node detail opens. These assets are derived from the complete `graph-data.js` export. Serve the site over HTTP so the browser can fetch the JSON. Raw downloads, SQLite databases, intermediate JSON, and generated reports are intentionally not committed to keep the repository small.

## Install build dependencies

```bash
python3 -m pip install -r requirements-build.txt
pnpm install
```

The browser artifact itself has no package runtime dependency.

## Validation gates

`pnpm check` runs the lightweight runtime/repository gate used by GitHub Actions. It only depends on committed files and verifies `graph-data.js`, `data/build-summary.json`, README/DATA_PIPELINE public counts, runtime endpoints, duplicate relations, review statuses, senses, connected-component claims, and browser asset parity.

`pnpm check:full` runs `scripts/validate_data.py`. It is the full rebuild/data-quality gate and requires the ignored raw downloads, SQLite database, processed analysis files, and generated reports to exist locally.

## Rebuild the lexicon

```bash
node scripts/extract_seed.mjs
python3 scripts/build_data.py build
```

Use a Python environment containing the packages in `requirements-build.txt`.

Inputs:

- `data/raw/FleLex_TT_Beacco.tsv`
- `data/raw/Lexique400.tsv`
- `data/raw/dbnary/fr_dbnary_ontolex.ttl.bz2` from `https://kaiko.getalp.org/static/ontolex/fr/fr_dbnary_ontolex_2026-07-01.ttl.bz2`
- `dict.js`
- `data/sources.json`
- `sql/schema.sql`
- `data/processed/editorial-seed.json` (generated from the historical `data.js`)

Outputs:

- `data/processed/wordcloud.sqlite`
- `data/processed/eligible-lexicon.csv`
- `data/reports/lexicon-audit-v1.md`
- `data/reports/lexicon-audit-sample-500.csv`

The build is destructive only to generated files under `data/processed` and `data/reports`. Raw downloads and the hand-authored `data.js` are never modified. These generated outputs are ignored by Git. Sources with `expected_sha256` in `data/sources.json` must match exactly; DBnary imports fail closed if the local archive does not match the pinned snapshot hash.

## Complete the stratified review

The completed v1 decisions are stored in `data/audit-review-v1.json`. Apply them to a clean rebuild and sync them into SQLite:

```bash
python3 scripts/apply_audit_review.py
python3 scripts/build_data.py sync-review
```

Accepted decisions are `agree`, `override_eligible`, `override_auxiliary`, `override_excluded`, and `defer`.

## Rebuild the global graph

```bash
python3 scripts/build_graph.py
node scripts/layout.mjs
python3 scripts/export_runtime.py
python3 scripts/build_summary.py
python3 scripts/validate_runtime.py
python3 scripts/validate_data.py
```

Outputs:

- `data/processed/graph-input.json`: combined layout graph
- `data/processed/layout-positions.json`: deterministic browser coordinates
- `graph-data.js`: complete reference runtime used by existing data validators
- `graph-core.js`, `graph-core.json`, `graph-details.json` and `graph-senses/`: validation reference, minimal startup payload, deferred relations and on-demand senses. `python3 scripts/split_runtime.py` regenerates them from the current reference runtime without a database.
- `data/build-summary.json`: checked public build manifest used by README and validation
- `data/reports/build-validation.md`: build evidence and invariant checks

The current checked build is recorded in `data/build-summary.json`: 9,067 rendered nodes, including 9,046 eligible lexemes and 21 support lexemes; 9,174 formal relations; 21,055 browser layout links; 45,095 French definitions; 74.2% formal-relation coverage for eligible rendered words; one connected component.

A rebuild is required whenever source snapshots or the A1/A2 foundational-content admission rule changes.

## Deterministic learner projection

`learner-content.js` is a separate browser projection of direct `fam + sourced + derivational_morphology` facts. It contains stable lexical-identity keys, endpoints, direction, conservative relation classifications, and observed same-structure examples; it does not duplicate French definitions, source examples, or generated teaching text.

```bash
python3 scripts/build_learner_content.py
python3 scripts/validate_learner_content.py
```

An observed structure is not a productive-rule claim. `semantic_derivation` and other opaque relations remain irregular-family facts. `data/learner-content-overrides.json` may only carry future teaching classifications or notes; it cannot alter sourced linguistic facts.

## Build the core-word gap list

```bash
python3 scripts/build_gap_list.py
```

Read-only against `data/processed/wordcloud.sqlite`; run it after any graph rebuild to refresh priorities.

Outputs:

- `data/reports/core-word-gap-list.csv`: sortable per-word gap table (`in_core=1` marks the current ~1,000 core words)
- `data/reports/core-word-gap-list.md`: bucket counts, rules, and top examples

Buckets follow this priority order: P1 high-frequency words with no official edge; P2 single-edge words; P3 multi-sense bridge words; P4 confusable candidates without a reviewed trap/compare edge; P5 B2–C1 words with DBnary senses but no syn/ant edge.

## Draft `compare` relations with a completion API

```bash
python3 scripts/ai_compare_draft.py pairs            # inspect candidates, no API call
python3 scripts/ai_compare_draft.py draft --dry-run  # inspect the first prompt
WORDCLOUD_API_KEY=... WORDCLOUD_MODEL=... python3 scripts/ai_compare_draft.py draft --limit 30
python3 scripts/ai_compare_draft.py stats
```

`WORDCLOUD_API_BASE` defaults to `https://api.openai.com/v1`; any OpenAI-compatible chat completion endpoint works. Standard library only, no new dependency. Credentials can also go in a `.env.local` file at the project root (`WORDCLOUD_API_KEY=...` / `WORDCLOUD_MODEL=...` lines) — it is git-ignored and loaded automatically; never hardcode keys in tracked scripts.

Candidates are official syn edges where both endpoints rank in the top 2,000 eligible lexemes by frequency and no compare edge exists yet (currently 412 pairs). Drafts are appended to `data/processed/ai-compare-drafts.json` — this JSON file is the durable store, because `build_graph.py` wipes and rebuilds `official_edges` on every run. The script is idempotent: keys already in the file are skipped, so interrupted runs and gap-filling re-runs cost nothing extra.

Review and publish:

1. Open `data/processed/ai-compare-drafts.json`, edit the draft text if needed, then set `review.status` to `accepted` or `rejected` with reviewer metadata.
2. Re-run the graph build (`build_graph.py` → `layout.mjs` → `export_runtime.py` → `validate_runtime.py` → `validate_data.py`). Accepted drafts are re-applied into `official_edges` as `relation='compare'`, `review_status='ai_reviewed'`, sourced to `wordcloud_evidence_checks` with the draft provenance (`origin`, `key`, `model`) in `source_record`.

AI drafts never enter `official_edges` without endpoint/type validation and an explicit accepted review decision. This is project review, not an automated proof that each teaching distinction is independently supported by an external evidence bundle.

## Draft first edges for zero-relation core words (P1)

```bash
python3 scripts/ai_first_edge_draft.py words            # inspect candidates, no API call
python3 scripts/ai_first_edge_draft.py draft --dry-run  # inspect the first prompt
python3 scripts/ai_first_edge_draft.py draft --limit 30 # pilot batch
python3 scripts/ai_first_edge_draft.py stats
```

Same credentials as the compare drafter (`.env.local` or env vars). Candidates are the top 1,000 eligible words by frequency with zero official edges — the `in_core` P1 set of the gap list. The model proposes up to 2 relations per word (`syn` / `ant` / `fam`) and is explicitly allowed to propose none. Every proposed partner is validated before it reaches the review file: the normalized lemma must exist as an `eligible` or `auxiliary` lexeme (auxiliary words like genre/type/milieu enter the graph as support nodes once a reviewed edge needs them), a wrong-POS guess falls back to a unique lexicon entry for that lemma, and anything else is discarded with a machine-readable reason recorded under `rejected` in the drafts file (`stats` shows the reason breakdown).

Drafts live in `data/processed/ai-first-edge-drafts.json` (durable store, idempotent — words with zero proposals are also recorded so re-runs never re-bill them). Review each proposal (`review.status` → `accepted` / `rejected`), then rebuild the graph. Accepted proposals become `ai_reviewed` official edges with confidence 0.7 and `origin: ai_first_edge_draft` provenance, and the pair is added to the seed layout signal so reviewed relations pull together in the global view.

## Review status semantics

- `sourced`: directly supported by a registered external source such as DBnary or Démonette.
- `editorial_seed`: hand-authored relation preserved from the historical editorial seed.
- `ai_reviewed`: AI-assisted draft accepted by project review after structural endpoint/type checks; not an external evidence claim.
- `editorial_reviewed`: legacy committed runtime relation accepted by project review before seed/AI provenance was split in the rebuild path.
- `human_reviewed`: reserved for future independently reviewed project assertions.

## Data boundaries

- `layout_links` influence cartography and do not count as official coverage.
- `official_edges` are sourced or project-reviewed claims shown to learners; only `sourced` means an external source directly supports the relation.
- `personal_links` remain browser-local under `wordcloud.personal.v2` and are not stored in this database.
- `CLUSTERS` in the original `data.js` are hand-authored prototype scaffolding, not Lexique data.


## Learning assets

`python3 scripts/build_form_index.py` uses the checked Lexique 4 snapshot to derive a bucketed search index for exact graph lemmas and parts of speech. Regenerate the index when the graph lexeme IDs or Lexique input change. The browser fetches a bucket while searching and keeps it in memory.

`learning/contexts.json` contains reviewed-for-inclusion sense bindings and AI-assisted teaching text, with independently identified BEL-RL-fr excerpts. It opens from the existing detail panel and is fetched on demand. `python3 scripts/validate_learning.py --atilf <local BEL export directory>` checks excerpts and source IDs in addition to the runtime checks. See [learning data sources](learning/SOURCES.md).
