# Third-Party Notices & Data Attribution

## Software Code

The original application and pipeline source code in this repository is licensed under the **MIT License** (see [LICENSE](LICENSE)).

## Vendored Libraries

- **ts-fsrs** (`learning/vendor/ts-fsrs.mjs`)
  - License: MIT License (see `learning/vendor/ts-fsrs.LICENSE.txt`)
  - Upstream: https://github.com/open-spaced-repetition/ts-fsrs

## Linguistic Datasets & Corpus Excerpts

Third-party lexical data and corpus excerpts are governed by their respective upstream licenses and are **not** relicensed under MIT.

1. **FLELex / Beacco (TreeTagger POS)**
   - Attribution: François, Gala, Watrin & Fairon (2014); Pintard & François (2020), CENTAL / UCLouvain
   - Source: https://cental.uclouvain.be/cefrlex/flelex/download/
   - License: **CC BY-NC-SA 4.0** (`https://creativecommons.org/licenses/by-nc-sa/4.0/`)
   - Usage: CEFR alignment (`level`) and radial difficulty bands in `graph-core.js` / `graph-data.js`. **Non-commercial only.**

2. **Lexique 4.00**
   - Attribution: New, Pallier, Schalchli, Bourgin & Gimenes (2026)
   - Source: https://www.lexique.org/
   - License: **CC BY-SA 4.0** (`https://creativecommons.org/licenses/by-sa/4.0/`)
   - Usage: Lemma/POS alignment, corpus frequencies, inflected form lookup (`learning/forms/`), IPA pronunciation and noun gender (`learning/meta/`).

3. **Démonette 2.0**
   - Attribution: Namer et al. (2023), *Démonette-2*, *Lexique* 33, DOI: https://doi.org/10.54563/lexique.1242
   - Source: https://demonette.fr/
   - License: **CC BY-SA 4.0** (`https://creativecommons.org/licenses/by-sa/4.0/`)
   - Usage: Sourced derivational word-family relations (`fam + sourced + derivational_morphology`) and `learner-content.js`.

4. **DBnary French Wiktionary Extract (Wiktionnaire)**
   - Attribution: Wiktionnaire contributors; structured OntoLex extraction by DBnary / GETALP (snapshot `2026-09-01`)
   - Source: https://kaiko.getalp.org/about-dbnary/
   - License: **CC BY-SA 3.0 or later** (`https://fr.wiktionary.org/wiki/Wiktionnaire:Licence`)
   - Usage: French sense definitions, Wiktionnaire usage examples (`graph-senses/`), and explicit synonym/antonym edges.

5. **CFDICT Reverse Index**
   - Attribution: CFDICT contributors via chine.in
   - Source: https://chine.in/mandarin/dictionnaire/CFDICT/
   - License: **CC BY-SA 3.0** (`https://creativecommons.org/licenses/by-sa/3.0/`)
   - Usage: Candidate Chinese gloss hints (`gloss` field).

6. **RL-fr v3.2 & BEL-RL-fr v3.2 (ATILF / CNRS)**
   - Attribution: ATILF — Réseau Lexical du Français (RL-fr v3.2, DOI: https://doi.org/10.82270/lexical-system-fr/v3.2) and Base d'Exemples du RL-fr (BEL-RL-fr v3.2, DOI: https://doi.org/10.82270/examples-ls-fr/v3.2)
   - License: **CC BY 4.0** (`https://creativecommons.org/licenses/by/4.0/`)
   - Usage: Short corpus excerpts (<= 12 words, average 3.81 words) with lexie/citation IDs and bibliographic metadata in `learning/contexts.json`. Quoted literary/press works retain their own separate rights; Chinese annotations and simplified French explanations are distinct editorial learning aids.

7. **Project Editorial Seed (`data.js`)**
   - Marked `local-only` in `data/sources.json` and **excluded** from the packaged static site (`dist/`). The 98 `editorial_seed` relations exported into `graph-core.js` / `graph-data.js` are authored by the repository owner (`Jinyan Shao`).
