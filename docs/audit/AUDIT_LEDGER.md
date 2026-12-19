# Wordcloud · 法语词网 第二轮深度知识审计持久化台账（Audit Ledger）

- **建立时间**：2026-12-09（最后暂停检查点：2026-12-10 19:01）
- **当前状态**：**已按用户指令暂停全部后台任务（0 个运行中任务 / 0 个运行中子代理）**
- **已落盘检查点（断点续跑零丢失）**：
  - 子系统 S1–S5、S8 的代码修复与验证文件已落盘（`contexts.json` ATILF 100/100 核对、`root-galaxies.mjs`、`patterns.mjs`、`core-relations.json`、`study.mjs`、`app.js`、`sw.js`、`scripts/audit_knowledge_gate.py`、`docs/audit/*.json`）。
  - 102 个微批次审校已完成并落盘 **39 / 102 批**（位于 `/Users/jinyanshao/.gemini/antigravity/brain/a44fb96d-cde5-40c8-a7a4-e0e09c9402b6/scratch/micro_results/`）：其中 **`lsc_01..09`（754 / 754 条核心学习释义，100%）已全部完成**，**`lex_001..030`（2,700 / 8,313 条词表节点，涵盖全部 A1/A2/B1）已完成**，剩余 `lex_031..093`（63 批）待恢复后从断点自动接续（脚本内置幂等跳过已落盘批次）。
- **恢复指引（跨窗口/压缩上下文后）**：
  1. 阅读本文件及同目录下的 JSON 验证记录（`docs/audit/*.json`）。
  2. 检查已修正知识资产：`learning/gloss-overrides.json`、`learning/pending-verification.json`、`learning/root-galaxies.mjs`、`learning/patterns.mjs`、`learning/core-relations.json`、`learning/contexts.json`、`learner-sense-content.js`。
  3. 运行 `python3 scripts/audit_knowledge_gate.py && pnpm check && pnpm test:unit` 获取实时精确统计与门禁状态。

## 一、独立权威语言学来源体系（本地可复核快照）

1. **DBnary / Wiktionnaire French OntoLex (`2026-09-01`)**：`data/processed/wordcloud.sqlite` → `lexeme_senses`（45,095 条法语义项释义，覆盖 9,021 / 9,067 节点）及 `official_edges` 同反义边。
2. **Lexique 4.00 (New et al., 2026, CC BY-SA 4.0)**：`data/raw/Lexique400.tsv` 及 `wordcloud.sqlite` → `lexique_entries`（189,863 词形、词性、名词性别、IPA 音标、语料词频、构词分解，覆盖 9,058 / 9,067 节点）。
3. **Démonette 2.0 (Namer et al., 2023, DOI: 10.54563/lexique.1242)**：`data/raw/demonette-2.0/`（`lexemes.csv`、`relations.csv`、`families.csv`，派生词族方向与构词模式权威来源）。
4. **ATILF RL-fr & BEL-RL-fr v3.2 (CNRS / ATILF, DOI: 10.82270/examples-ls-fr/v3.2)**：已从 ORTOLANG 官方仓库下载全部 4 个词性分卷 XML 至 `data/raw/atilf-bel-v3.2/bel-*.xml`，完成 `validate_learning.py --atilf` 100/100 原文引文与 `rl`/`bel` ID 核验，并逐条对比完整 `<quote>` 上下文。
5. **FLELex / Beacco (CENTAL / UCLouvain)**：`data/raw/FleLex_TT_Beacco.tsv`（CEFR 分级词频分布；审计中已结合 Lexique 4.00 交叉识别 TreeTagger 自动标注幽灵词条）。
6. **CNRTL / TLFi & Dictionnaire de l’Académie française**：用于词源同形异义词（如 *lire* NOM < *libra* vs *lire* VER < *legere*；*portare* vs *portus/porta*；*tenere* vs *tendere*；*fundus* vs *fundere*）交叉核定。

## 二、全量审计对象清单与批次追踪

| 编号 | 审计对象 | 总量 | 校验层级 | 当前状态 |
| :--- | :--- | ---: | :--- | :--- |
| S1 | ATILF 语料卡片 (`learning/contexts.json`) | 100 条（99 词位） | 官方 BEL-RL-fr v3.2 XML 全文核对 + 逐条人工语言学复核 | 已完成逐条审校，待写入修正 |
| S2 | 词形检索与元数据 (`learning/forms/` & `meta/`) | 48,417 词形键 / 9,058 元数据 | Lexique 4.00 全量对齐核查 + 阅读器多词元消歧检查 | 已完成核查 |
| S3 | 词根星系 (`learning/root-galaxies.mjs`) | 24 个词根星系（遍历全部 9,067 节点） | CNRTL/TLFi 拉丁希腊词源 + 同形异义词 POS 过滤 | 已完成全量排查，待写入修正与记录 |
| S4 | 构词规律 (`learning/patterns.mjs`) | 17 条规律 + 190 对动态 `-ment` 副词 | Démonette 2.0 + Lexique 4 词性/性数/异干补充/语义漂移核查 | 已完成全量排查，待写入修正与记录 |
| S5 | 核心辨析与图谱边 (`core-relations.json` & `official_edges`) | 218 核心关系 + 28 `familyInsights` + 9,174 官方边 | POS 等价性、派生方向、同义/对比边界核查 | 已完成全量排查，待写入修正与记录 |
| S6 | 核心学习释义与例句 (`learner-sense-content.js`) | 754 条（分 `lsc_01`..`lsc_04` 4 批） | 逐条对照 DBnary 法语释义 + Lexique 4 POS/性别审校 | 进行中 |
| S7 | 全站词表节点释义与缺漏 (`graph-core.js` / `gloss-overrides.json`) | 8,313 条非 LSC 节点（含 841 缺失释义，分 `lex_01`..`lex_24` 24 批）+ 754 LSC 节点 = **9,067 条 (100%)** | 逐条对照 DBnary 法语释义 + Lexique 4 审校；无可靠依据者标记 `pending_verification` | 进行中 |
| S8 | 学习判题、FSRS 调度、SW 缓存升级与质量门禁 | `study.mjs`、`sw.js`、`audit_knowledge_gate.py` | 重音碰撞测试、SW 旧缓存升级 E2E 测试、故障注入负向测试 | 待执行 |
