# 发布合规评估、数据源溯源、长期访问与跨设备同步

## 1. 全范围发布合规审计（源码、构建输入、Git 历史与产物）

### 1.1 检查范围与实际结论

合规核查覆盖了**公开 Git 仓库源码、构建输入、已存在 Git 历史、Pages/Release 静态构建产物（`dist/`）**，结论如下：

| 范围 | 现存受限或需注意资产 | 实际状态与处理 |
|---|---|---|
| **Pages / Release 静态产物（`dist/`）** | `data.js`（`local-only`）、`dict.js`、`graph-data.js` | **已清除**：`scripts/build_dist.py` 与 `.github/workflows/pages.yml` 已不再将上述 3 个文件打入 `dist/`；`dist/` 仅含浏览器实际加载的静态文件、`LICENSE` 与 `NOTICE.md`。 |
| **公开 Git 历史（`main` 与 `codex/original-map-learning`）** | `data.js`（自 `c3ed9b6` 起）、`dict.js`（`e62ace5`）、`graph-data.js`（`4e6e7b1` 起）、`data/sources.json`、AI/人工审校数据（`data/phase3/`、`data/phase4/`、`data/audit-review-v1.json`） | **已存在于既有历史中（不擅自重写历史）**：仅将 `data.js` 移出 `dist/` 只能防止 Pages 静态端点直接下发，不能消除公开仓库历史中的源码/数据可见性。若未来需做公开洁净发布，必须在获得明确授权后决定采用独立公开分支/仓库导出，而非静默改写历史。 |
| **本地构建输入（未跟踪、已被 `.gitignore` 排除）** | `data/raw/FleLex_TT_Beacco.tsv`、`Lexique400.tsv`、`demonette-2.0/`、`dbnary/`、`data/processed/wordcloud.sqlite`、`data/reports/` | **未纳入 Git 与发布包**：仅用于本地离线重建与校验。 |

### 1.2 `98` 条 `editorial_seed` 边来源与权利归属追溯

- **源码追溯**：全部 `editorial_seed` 边来自根目录 [data.js](../data.js)（第 15–345 行定义 `NODES` 与 `EDGES`，由 `scripts/extract_seed.mjs` 提取至 `data/processed/editorial-seed.json`，再由 `scripts/build_graph.py` 以 `relation_review_status='editorial_seed'` 导入 `official_edges`）。
- **Git 提交记录**：
  - `c3ed9b6095472d310bd2728619eb6c4dc33449c2`（2026-07-31，`Jinyan Shao <jinyanshao@proton.me>`）：首次提交 `data.js`（404 行）。
  - `5a4f816e500fc1b8b371acbc5d54aefca5030fca`（2026-07-31，`Jinyan Shao <jinyanshao@proton.me>`）：更新项目标识注释。
- **许可边界说明**：`data.js` 文件头未附带 `CC BY-SA 4.0` 声明；`data/sources.json` 将 `wordcloud_evidence_checks` 登记为 `license_id: "project-local"`、`commercial_use: "local-only"`、`redistribution: "local-only"`。因此在未获作者本人（`Jinyan Shao`）明确授权前，**不得将这 98 条 `editorial_seed` 边自行声明为 `CC BY-SA 4.0`**。

### 1.3 FLELex CEFR 与 ShareAlike 兼容性研究及数据层解耦方案

- **为何不能用 Lexique 词频简单替代 FLELex**：语料词频反映母语文本出现概率，而 FLELex（CENTAL / UCLouvain）基于法语教材与分级读物统计，反映学习者从 A1 到 C2 的教学进阶顺序（例如教室/日常交际高频词 vs 新闻高词频抽象名词），两者教学价值不可互相替代。
- **同类开放替代资源核查**：
  - **EFLLex**（CENTAL）：为**英语** CEFR 资源，且同样采用 `CC BY-NC-SA 4.0`。
  - **Kelly Project**：公开九语种词表**不含法语**。
  - **Leipzig Corpora / Lexique 4**：仅提供语料频率，不提供 CEFR 教学分级。
  - **传统法语教学分级参考（如 *Référentiel A1–B2* / Didier 等）**：属于独立版权教材参考出版物，无法直接作为开放共享数据集并入公开衍生包。
- **推荐工程架构（数据层解耦，保留完整个人学习版）**：
  1. **个人学习版（当前保留）**：完整保留 FLELex CEFR 等级与径向坐标，供本人非商业学习使用。
  2. **公开发行数据层独立架构（待立项开关）**：将 CEFR 分级从核心图拓扑中解耦为“核心词网层（Lexique 4 + Démonette 2 + DBnary + CFDICT，可统一兼容 `CC BY-SA 4.0`）+ 可选本地 CEFR 分级覆盖包（`cefr-pack`）”。未来公开站点仅分发 `BY-SA` 核心层与开放/自编教学标签，用户或本人在本地加载可选 `FLELex` 数据包即可恢复完整 CEFR 径向分带，不因公开合规而牺牲个人学习版的教学分级精度。

### 1.4 第三方数据源版本与署名边界（已核实）

- **FLELex / Beacco**：`CC BY-NC-SA 4.0`，`data/raw/FleLex_TT_Beacco.tsv`，SHA-256 锁定于 `data/sources.json`（仅限个人非商业使用）。
- **Lexique 4.00**：`CC BY-SA 4.0`，覆盖 `learning/forms/`（48,417 个屈折键）、`learning/meta/`（9,058 节点 IPA/名词性别/8,269 词常见变位词形）。
- **Démonette 2.0**：`CC BY-SA 4.0`，驱动 3,077 条来源确认词族边与 `learner-content.js`。
- **DBnary / Wiktionnaire**：`CC BY-SA 3.0+`（快照 `official-snapshot-2026-09-01`），提供 45,095 条义项与 8,982 词的 63,695 条 Wiktionnaire 例句。
- **CFDICT**：`CC BY-SA 3.0`，提供基础中文词义提示候选。
- **RL-fr v3.2 & BEL-RL-fr v3.2（ATILF）**：`CC BY 4.0`，`learning/contexts.json` 含 99 词 / 100 条片段（最长 12 词，平均 3.81 词），附带 `rl`/`bel` 编号及 84 条书目元数据，已注明被引用文学作品保留各自独立版权。
- **ts-fsrs**：`MIT License`，`learning/vendor/ts-fsrs.mjs`。

---

## 2. 长期访问方案比较

| 方案 | 合规边界 | 操作与维护成本 | 隐私与可靠性 | 结论 |
|---|---|---|---|---|
| **本机持久化预览（`launchd` + `dist/`）** | 个人非商业自用，合法 | 低（模板已就绪，需时一行启用） | 极高（零外传、断网可用） | **当前推荐日用方案** |
| **私有零信任远程访问（Tailscale / Cloudflare Access 限本人登录）** | 仅本人设备访问，不构成公众再分发 | 中（需在线主机或静态私有站点 + 身份策略） | 高（非公开） | **当前推荐多端私有访问** |
| **公开 GitHub Pages / 公开静态托管** | 需先完成 FLELex 解耦或授权 + 确认 `editorial_seed` 授权 + 处理公开 Git 历史可见性 | 极低（CI 自动打包 `dist/`） | 公开只读 | **暂缓公开部署，等待许可决策** |

---

## 3. 跨设备同步方案比较（真实工程评估）

当前 `learning/study-store.mjs` 已原生支持**无损合并导入（`mergeBackup`）**：对 FSRS 卡片按更高 `reps` / 更新时间单调合并，对个人词、连接与笔记取并集。在此基础上对比三条跨设备路径：

| 方案 | 操作成本 | 隐私性 | 冲突处理 | 数据恢复 | 维护成本 |
|---|---|---|---|---|---|
| **1. 手动导出 + 合并导入（iCloud Drive / AirDrop / Syncthing 传递 JSON）** | 每次跨设备需点导出与导入 | **最高**（纯本地文件，不经第三方服务） | 已通过 `mergeBackup` 解决（保留双端新增词与较高 FSRS 次数；**注：单端删除的个人词若在另一端仍存在且未引入墓碑标记，合并后会按并集保留**） | 高（任意历史 JSON 可验证恢复） | **零**（已上线可用） |
| **2. BYO 自有存储同步（私有 WebDAV / Nextcloud / 加密私有 Gist，前端输入 Token）** | 首次填凭据，之后可点击或定时自动同步 | 高（数据存于本人可控存储，可前端先行加密） | 需给 `wordcloud.personal.v2` 增加 `deletedAt` 墓碑（tombstone）+ FSRS review-log 幂等去重，否则无法同步删除操作 | 高（依赖远端版本历史） | 低（无自建后端，仅前端适配器与 CORS/鉴权调试） |
| **3. 自建轻量同步后端（Tailscale 内网或 Cloudflare Worker + KV / SQLite）** | 首次需部署服务端并配置私有认证 | 高（取决于自控节点/加密） | 服务端按时间戳 + 墓碑做原子合并 | 需定期备份服务端存储 | 中高（需要维护服务可用性、密钥轮换与域名） |

> 结论：日常以**“导出备份 + 合并导入”**立即可用；若高频在手机与桌面交替学习，下一步最划算的演进是在不增加账号中心的前提下，给 `study-store.mjs` 补齐 `tombstones`（删除标记）并接入 **BYO WebDAV / 加密私有远端适配器**。
