# wordcloud — Carte lexicale interactive du français

> **Accès direct en ligne** :
> - **Français (interface 100 % française)** : https://jinyanshao.github.io/wordcloud/?lang=fr
> - **Chinois–Français (`中文–法语`, par défaut)** : https://jinyanshao.github.io/wordcloud/
> - *Liens directs par mot* : [`?lang=fr&word=écrire`](https://jinyanshao.github.io/wordcloud/?lang=fr&word=%C3%A9crire) · [`?lang=fr&word=aller`](https://jinyanshao.github.io/wordcloud/?lang=fr&word=aller) · [`?lang=fr&word=porte`](https://jinyanshao.github.io/wordcloud/?lang=fr&word=porte)

En tant qu'apprenante de français installée en Suisse romande, j'ai conçu **wordcloud** comme un outil de travail quotidien plutôt qu'un simple dictionnaire alphabétique. Je suis partie d'un constat simple : on mémorise bien mieux un mot lorsqu'on voit comment il rayonne autour d'une famille morphologique, de ses nuances d'usage, de ses antonymes et de ses faux amis.

L'application fonctionne entièrement dans le navigateur, sans framework frontend ni serveur applicatif : le rendu Canvas, la recherche par formes fléchies (Lexique 4), les définitions Wiktionnaire chargées à la demande, le lecteur interactif de textes et la répétition espacée locale (FSRS) reposent sur des artefacts statiques reproductibles.

---

## Aperçu sur ordinateur, tablette et mobile

| Ordinateur (`1440×960`) | Tablette (`768×1024`) | Mobile (`390×844`) |
| :---: | :---: | :---: |
| ![Vue focus sur ordinateur](docs/screenshots/desktop-focus.png) | ![Vue focus sur tablette](docs/screenshots/tablet-focus.png) | ![Vue focus sur mobile](docs/screenshots/mobile-focus.png) |

---

## Ce que propose l'application

- **Carte globale radiale (`9 067` nœuds) & points d'entrée thématiques** : le rayon reflète le niveau CECR et la fréquence (mots fréquents au centre, lexique plus avancé en périphérie) ; l'angle regroupe les mots par proximité sémantique et dérivationnelle calculée de façon déterministe, avec des accès thématiques directs dès l'ouverture (*lent*, *aller*, *savoir / connaître*, *jour*, *écrire*).
- **Graphe focalisé & 160 nuances bilingues (`FR / 中文`)** : un clic sur un mot déploie ses relations formelles codées par couleur (dérivation Démonette, synonymie/antonymie DBnary, comparaisons pédagogiques annotées avec explication complète dans le panneau latéral en français et en chinois) tout en gardant les candidats automatiques séparés en pointillés fins.
- **Recherche par formes fléchies (`Lexique 4`)** : saisir `chevaux`, `écrivent` ou `prenaient` renvoie directement au lemme (`cheval`, `écrire`, `prendre`), avec API, genre grammatical et formes courantes cliquables pour écouter la prononciation française (audio natif Wiktionnaire / Lingua Libre avec repli synthèse vocale et préchargement compatible iOS Safari).
- **Lecteur de textes & révision espacée (`FSRS`)** : collez un texte français pour analyser chaque mot en contexte (y compris les élisions comme `l'`), ajoutez vos propres mots, liens et notes, puis révisez avec `ts-fsrs` (rappel libre ou dictée en contexte) et exportez/fusionnez vos données en JSON entre appareils.
- **Interface bilingue pure (`Français / 中文`)** : bascule instantanée `FR / 中文` synchronisée avec l'URL (`?lang=`), avec un mode `?lang=fr` 100 % francophone garanti sans sinogrammes.

---

## Architecture et garanties d'ingénierie

Je me suis concentrée sur la traçabilité des données et la légèreté du runtime :

- **Chargement paresseux strict** : au démarrage, le navigateur ne charge que le graphe minimal (`graph-core.js`), l'i18n et les index légers ; les `45 095` définitions Wiktionnaire (`graph-senses/`), les `48 417` clés de formes fléchies (`learning/forms/`) et les métadonnées (`learning/meta/`) sont fragmentés en 64 seaux et chargés uniquement à la demande.
- **Séparation stricte des sources et des annotations** : les relations issues de Démonette / DBnary sont marquées `sourced` ; les comparaisons pédagogiques ou aides rédigées sont explicitement étiquetées comme annotées par le projet (`editorial_reviewed` / `ai_reviewed`), sans jamais être présentées comme des preuves lexicographiques externes.
- **Pipeline déterministe et portes de validation CI** : les coordonnées du graphe, la connectivité (1 seule composante connexe, 0 nœud isolé), la cohérence des fragments, les tests unitaires (`bun test` + `unittest`) et la recette Playwright + `axe-core` multi-écrans sont vérifiés automatiquement dans GitHub Actions avant tout déploiement sur GitHub Pages.

### Lancer en local & vérifier

```bash
# 1. Démarrer le serveur de prévisualisation statique
bun scripts/preview.mjs . 8877
# Ou avec Python : python3 -m http.server 8877

# 2. Exécuter la suite complète de tests et contrôles
bun test
python3 -m unittest discover -s tests -p "test_*.py"
python3 scripts/validate_runtime.py
python3 scripts/split_runtime.py --check
python3 scripts/validate_learning.py

# 3. Exécuter la recette Playwright multi-écrans (desktop, mobile 360/390, tablette 768/820/1024)
bun scripts/final_acceptance.mjs
```

Pour la reconstruction complète depuis les sources brutes (`FLELex`, `Lexique 4`, `Démonette 2`, `DBnary`, `CFDICT`, `RL-fr`), voir [DATA_PIPELINE.md](DATA_PIPELINE.md) et [learning/SOURCES.md](learning/SOURCES.md).

---

## English Summary

**wordcloud** is a zero-framework, static browser French lexical graph I built while learning French in French-speaking Switzerland. Instead of treating vocabulary as an isolated alphabetical list, it organizes `9,046` eligible French words radially by CEFR level and frequency, and expands each selected word into a typed constellation of derivations, synonyms, antonyms, pedagogical nuances, and confusables.

- **Two polished UI modes**: [Pure French (`?lang=fr`)](https://jinyanshao.github.io/wordcloud/?lang=fr) and [Chinese–French (default)](https://jinyanshao.github.io/wordcloud/), with shareable `?word=` deep links, curated entry constellations, and 160 bilingual (`FR / ZH`) core nuance explanations in the side panel.
- **Learning workflow**: inflected-form search (`chevaux → cheval`), native French audio pronunciation with iOS Safari gesture-safe prefetch, an interactive text reader with elision breakdown, personal notes/links, local `ts-fsrs` spaced repetition, and JSON cross-device backup/merge.
- **Verified engineering**: deterministic graph export (`9,067` rendered nodes, `9,187` formal relations, `45,095` French definitions, single connected component), 64-shard lazy loading, `49/49` automated unit tests (`bun test` + `unittest`), and CI-enforced multi-viewport Playwright + `axe-core` acceptance checks across desktop (`1440×960`), mobile (`360×780`, `390×844`), and tablet (`768×1024`, `820×1180`, `1024×768`).

---

## 中文说明

面向中文母语者与法语学习者的交互式法语词汇关系网络（支持 `中文 / Français` 纯净双语实时切换、主题策展入口、160 条中法深度辨析解析与单字深链直达）：

当前规模（见 `data/build-summary.json`）：9,067 个渲染节点 · 9,187 条正式关系 · 21,055 条布局连接 · 45,095 条法语义项定义 · 74.2% 主词至少有一条正式关系 · 全图单连通分量。

---

## Sources linguistiques et licences / Data Sources & Licenses

| Source | Rôle | Licence |
|---|---|---|
| [FLELex / Beacco](https://cental.uclouvain.be/cefrlex/flelex/download/) | Niveaux CEFR et position radiale | CC BY-NC-SA 4.0 (**non commercial**) |
| [Lexique 4.00](https://www.lexique.org/) | Index des formes fléchies, API, genre, fréquences | CC BY-SA 4.0 |
| [Démonette 2.0](https://demonette.fr/) | Dérivation morphologique et familles lexicales | CC BY-SA 4.0 |
| [DBnary / Wiktionnaire](https://kaiko.getalp.org/about-dbnary/) | Définitions françaises, exemples, synonymes/antonymes | CC BY-SA 3.0+ |
| [CFDICT](https://chine.in/mandarin/dictionnaire/CFDICT/) | Gloses chinoises de référence | CC BY-SA 3.0 |
| [RL-fr & BEL-RL-fr v3.2 (ATILF)](https://doi.org/10.82270/lexical-system-fr/v3.2) | Collocations et courts extraits attestés | CC BY 4.0 (droits des œuvres cités réservés) |
| [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | Algorithme local de répétition espacée FSRS | MIT (`learning/vendor/ts-fsrs.LICENSE.txt`) |

- **Code applicatif** : licence **MIT** (voir [LICENSE](LICENSE)).
- **Données linguistiques et dérivés du graphe** : soumis aux licences amont ci-dessus (en particulier **FLELex CC BY-NC-SA 4.0**, usage non commercial uniquement) ; détails complets dans [NOTICE.md](NOTICE.md), `data/sources.json` et [learning/SOURCES.md](learning/SOURCES.md).
