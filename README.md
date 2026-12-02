# wordcloud

Live Demo: https://jinyanshao.github.io/wordcloud/

An interactive French vocabulary graph demo built from DBnary/Wiktionary-derived lexical data. Built while learning French myself, not as an academic exercise — this project doubles as evidence of a long-term commitment to living and working in French-speaking Switzerland.

## Engineering Summary

- Static browser application backed by a reproducible lexical-data pipeline that exports `graph-data.js` and `data/build-summary.json`.
- External linguistic sources are explicitly listed, versioned, and license-scoped, with pinned DBnary snapshot checks in the rebuild path.
- Graph generation separates source-grounded formal relations from layout-only signals, then exports deterministic coordinates for repeatable browser rendering.
- Automated gates validate source hashes, full rebuild invariants when raw data is present, and clean-checkout runtime consistency for the committed static release.
- Cross-platform reproducibility work keeps graph layout stable across environments instead of depending on ad hoc generated coordinates.
- GitHub Pages deploys the packaged static site from `main`, and CI blocks deployment when the generated build summary drifts from documentation.
- DBnary/Démonette relations are marked as sourced; AI-assisted or hand-authored project relations are marked separately as project-reviewed, not as externally evidence-checked claims.

面向中文母语者的法语词汇关系网络。不是词典，而是一张可以探索的词网：全景呈现学习进阶与自然词群，聚焦呈现每个词的正式关系、法语义项与教学辨析。

## 产品形态

- **全景词网**：9,000+ 词的交互散点图。半径表示学习进阶（越靠中心越高频、越基础），角度表示可信关系形成的自然词群，坐标构建时计算并固定，每次打开一致。
- **聚焦词网**：点击任意词，以它为中心发散出正式关系——不同关系不同颜色，实线为确认关系，虚线为少量自动候选。侧栏词卡优先展示法语义项（Wiktionnaire），再展示中文提示与关系辨析。
- **关系分层**：词族派生（Démonette）、明示近义/反义（Wiktionnaire/DBnary）来自可追溯数据源；`compare` 等教学辨析为 AI 辅助或手工编辑并经项目审校；拼写/读音相似只作为虚线候选，不冒充语言事实。

当前规模（见 `data/build-summary.json`）：9,067 个渲染节点 · 9,187 条正式关系 · 21,055 条布局连接 · 45,095 条法语义项定义 · 74.2% 主词至少有一条正式关系 · 全图单连通分量。

## 快速开始

浏览器直接用静态文件即可，无需构建。仓库保留已经导出的 `graph-data.js`，所以可以直接打开本地页面：

```bash
python3 -m http.server 8000
# 打开 http://localhost:8000/index.html
```

## 数据管线

浏览器只消费 `graph-data.js`。原始数据、SQLite、中间 JSON 和报告体积较大，不随仓库提交；需要重建时再下载来源数据并生成到 `data/raw/`、`data/processed/` 和 `data/reports/`。

```bash
python3 -m pip install -r requirements-build.txt
pnpm install

python3 scripts/build_data.py build        # 词库（FleLex + Lexique + CFDICT）
python3 scripts/apply_audit_review.py      # 应用 v1 分层抽检决定
python3 scripts/build_data.py sync-review
python3 scripts/build_graph.py             # 关系图：候选、正式边、制图边
node scripts/layout.mjs                    # 确定性坐标
python3 scripts/export_runtime.py          # 导出浏览器载荷与 data/build-summary.json
python3 scripts/build_summary.py           # 可单独从 graph-data.js 刷新构建摘要
python3 scripts/validate_runtime.py        # clean checkout 静态发布校验（同 pnpm check）
python3 scripts/validate_data.py           # full rebuild / data-quality 校验（同 pnpm check:full，需要 raw/processed 数据）
```

辅助工具：

- `python3 scripts/build_gap_list.py` — 核心词缺口清单（哪些高频词最缺正式关系）
- `python3 scripts/ai_compare_draft.py` — 为高频近义对起草 `compare` 教学辨析（completion API，人工接受后以 `ai_reviewed` 入库）
- `python3 scripts/ai_first_edge_draft.py` — 为零关系核心词起草首条正式关系（同上）

完整说明见 [DATA_PIPELINE.md](DATA_PIPELINE.md)。

### AI 起草配置

两个 AI 起草脚本读取环境变量 `WORDCLOUD_API_KEY` / `WORDCLOUD_MODEL` / `WORDCLOUD_API_BASE`，或项目根目录的 `.env.local`（已被 `.gitignore` 忽略，请勿提交密钥）。AI 草稿一律先写入 `data/processed/ai-*-drafts.json`，通过结构与端点校验并被人工接受后，下次 `build_graph.py` 重建时才进入正式词网；它们不标记为 DBnary/Démonette sourced，也不声称逐项外部证据已自动证明。

## 数据来源与许可

| 来源 | 用途 | 许可 |
|---|---|---|
| [FLELex / Beacco](https://cental.uclouvain.be/cefrlex/flelex/download/) | CEFR 等级与频率 | CC BY-NC-SA 4.0（**非商业**） |
| [Lexique 4.00](https://www.lexique.org/) | 词形索引、IPA 音标、名词性别与频率 | CC BY-SA 4.0 |
| [Démonette 2.0](https://demonette.fr/) | 直接派生与词族 | CC BY-SA 4.0 |
| [DBnary（Wiktionnaire）](https://kaiko.getalp.org/about-dbnary/) | 法语义项、例句、明示近义/反义 | CC BY-SA 3.0+ |
| [CFDICT](https://chine.in/mandarin/dictionnaire/CFDICT/) | 中文释义提示 | CC BY-SA 3.0 |
| [RL-fr / BEL-RL-fr v3.2（ATILF）](https://doi.org/10.82270/lexical-system-fr/v3.2) | 语境搭配与真实语料短摘录 | CC BY 4.0（原引文作品版权独立） |
| [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | FSRS 间隔重复记忆调度 | MIT（见 `learning/vendor/ts-fsrs.LICENSE.txt`） |

每个核心构建来源的版本、哈希与用途登记在 `data/sources.json`；学习资源署名与边界说明见 [learning/SOURCES.md](learning/SOURCES.md)。

## 许可

- **软件代码**：本项目自有源码采用 MIT 许可证发布（见 [LICENSE](LICENSE)）。
- **第三方语言学数据与衍生词网产物**：受上表各上游数据源许可约束，**不属于 MIT 授权范围**。**特别注意 FLELex 为 CC BY-NC-SA 4.0，包含其分级或频率衍生信息的词网数据产物不得用于商业用途**；再分发基于 Lexique 4 / Démonette 2 / DBnary / CFDICT 的数据产物时，须保留署名并以相同方式共享（CC BY-SA），同时遵守 `data/sources.json` 中对局部审校种子（`data.js`）的限制声明。

## 仓库结构

```
index.html / app.js / styles.css   浏览器端（无框架，canvas 渲染）
graph-data.js                      生成的浏览器载荷（勿手改）
scripts/                           数据管线与 AI 起草脚本
sql/schema.sql                     SQLite 结构
data/sources.json                  来源登记
```
