# 发布合规评估、长期访问与跨设备学习方案

## 1. 数据来源与发布合规审计

### 1.1 本轮已直接解决的问题

1. **`data.js`（`local-only`）、`dict.js` 与 `graph-data.js` 已移出静态发布包**
   - `index.html` 实际仅加载 `graph-core.js`、`learner-content.js`、`learner-sense-content.js`、`app.js`，并按需读取 `graph-senses/` 与 `learning/`。
   - 新增 `scripts/build_dist.py`（`pnpm build:dist`）并同步更新 `.github/workflows/pages.yml`，`dist/` 仅打包真实运行的静态产物，不再随站分发 `data.js`、`dict.js` 与冗余的 `graph-data.js`。
2. **ATILF（RL-fr / BEL-RL-fr v3.2）引文权利与完整署名已闭环**
   - 对 `learning/contexts.json` 全部 99 词 / 100 条语境记录实测：最短摘录仅片段级引用，**最长 12 词、平均 3.81 词**，其中 84 条附带书目/URL 信息，100 条全部保留 `rl`、`bel` 编号及 `CC BY 4.0` DOI 链接。
   - 网站界面“图的语言 → 完整数据来源与许可”及仓库根目录 [NOTICE.md](../NOTICE.md) 均已补齐全部 7 类数据源的作者、版本、链接及许可边界说明。
3. **跨项目测试依赖已解除**
   - `playwright` 与 `@axe-core/playwright` 已正式写入 `package.json` `devDependencies` 与 `pnpm-lock.yaml`，`pnpm test:e2e` 不再依赖外部仓库目录。

### 1.2 仍需解决的公开发布障碍（未掩盖，不永久受限）

| 阻塞项 | 具体冲突原因 | 影响的产物 | 具体解决路径 |
|---|---|---|---|
| **FLELex (`CC BY-NC-SA 4.0`) 与 ShareAlike (`CC BY-SA 4.0` / `3.0+`) 兼容性** | `graph-core.js` / `graph-data.js` 将 FLELex 的 CEFR 等级与径向坐标（`CC BY-NC-SA 4.0`）直接融合进衍生自 Lexique 4（`CC BY-SA 4.0`）、Démonette 2（`CC BY-SA 4.0`）、DBnary（`CC BY-SA 3.0+`）和 CFDICT（`CC BY-SA 3.0`）的同一衍生数据集。按 CC 4.0 规则，`CC BY-SA 4.0` 不允许对衍生作品附加 `NC`（非商业）限制，`CC BY-NC-SA 4.0` 亦不允许去掉 `NC` 转为 `BY-SA`。 | 公开再分发 `graph-core.js` / `graph-data.js`（及包含它们的 GitHub Pages 公开站点） | **路径 A（保留 CEFR 分级）**：向 CENTAL / UCLouvain（FLELex 作者团队：Thomas François 等）申请将本项目非商业/教育衍生分级数据用于公开在线展示或获得 `BY-SA` 兼容书面授权。<br>**路径 B（构建纯 BY-SA 公开版，推荐工程路径）**：在管线中增加 `--public-by-sa` 构建模式，用 `Lexique 4.00` 词频分带（`CC BY-SA 4.0`）或独立编写/开放许可 CEFR 映射替代 FLELex 坐标与 `level`，公开站点分发纯 `CC BY-SA 4.0` 数据包，本地继续保留完整的 FLELex 个人学习版。 |
| **`editorial_seed`（98 条）公开授权标识** | `data.js` 在 `data/sources.json` 中标为 `local-only`，虽然 `data.js` 已不再打包进 `dist/`，但其中 98 条 `editorial_seed` 边已导出至 `graph-core.js`。 | `graph-core.js` 中的 98 条 `editorial_seed` | 由作者本人（`Jinyan Shao`）确认将这 98 条自编教学边随衍生词网以 `CC BY-SA 4.0` 一并发布（或改为在 `NOTICE.md` 中单独声明其由项目作者以 `CC BY-SA 4.0` 贡献），即可彻底消除残留标注矛盾。 |

---

## 2. 长期访问与托管方案比较

Wordcloud 是纯静态站点（无后端数据库、无外部必选 API）。

| 方案 | 法律/许可合规性 | 可用性与维护成本 | 适用阶段 |
|---|---|---|---|
| **A. 本机长期常驻预览（`launchd` + `dist/` 或工作区）** | **立即可用、完全合法**。属于纯个人本地学习使用，不发生对外再分发，不受 `FLELex BY-NC-SA` 对外分发的 ShareAlike 冲突制约。 | 极低。配合仓库提供的 [launchd.wordcloud.plist.example](../scripts/launchd.wordcloud.plist.example) 开机自启 `http://127.0.0.1:8877/`，彻底摆脱临时终端进程。 | **当前最推荐（个人长期日用）** |
| **B. 私有内网/零信任访问（Tailscale / Cloudflare Access 仅本人登录）** | **个人私有使用**（仅本人设备通过身份验证访问静态目录，不构成向公众再分发）。 | 中等。需一台长期在线的 Mac/NAS 或私有静态节点，手机、iPad 与桌面端均可打开同一书签。 | **当前适合多设备私有日用** |
| **C. 公开静态托管（GitHub Pages / Cloudflare Pages）** | **需先解除第 1.2 节 FLELex 障碍**（获取授权或切换为 `--public-by-sa` 构建）并确认 98 条 `editorial_seed` 边以 `CC BY-SA 4.0` 发布。 | 最低（CI 自动构建 `dist/` 发布，零服务器维护）。 | **完成 FLELex 解耦后作为正式公开产品发布** |

### 启用本机持久化服务（macOS `launchd`，需时按需安装）

仓库提供模板 [launchd.wordcloud.plist.example](../scripts/launchd.wordcloud.plist.example)（未擅自写入系统目录），按需安装后即可开机自动在 `http://127.0.0.1:8877/` 稳定访问：

```bash
cp scripts/launchd.wordcloud.plist.example ~/Library/LaunchAgents/com.jinyanshao.wordcloud.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.jinyanshao.wordcloud.plist
```

停止或移除：`launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.jinyanshao.wordcloud.plist`

---

## 3. 跨设备学习演进方案

- **当前已就绪方案（零服务端、隐私优先）**：
  - 学习进度（`wordcloud.study.v1`）与个人词网/连接/笔记（`wordcloud.personal.v2`）通过 **我的学习 → 备份与恢复 → 导出备份** 一键导出为经校验的 `wordcloud-backup-YYYY-MM-DD.json`。
  - 配合 iCloud Drive 文件夹、AirDrop 或 Syncthing，在手机/平板/另一台电脑打开站点后导入恢复即可同步（恢复前强制校验版本/结构并提示先导出当前数据，避免误覆盖）。
- **后续平滑升级路径**：
  - 因状态层已集中封装在 `learning/study-store.mjs` 并采用 `word|pos` 稳定主键与单文件 JSON 格式，后续可无痛接入 **BYO Sync（自带存储同步）**：例如基于用户自填凭据的私有 WebDAV / Nextcloud、私有 GitHub Gist 或局域网轻量同步端点，按时间戳/FSRS `reps` 做字段级合并，无需引入中心化账号服务器。
