import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const deps = process.env.WORDCLOUD_TRIAL_DEPS;
const req = createRequire(deps ? `${deps}/_` : import.meta.url);
const {chromium, devices} = req('playwright');
let AxeBuilder = null;
try {
  AxeBuilder = req('@axe-core/playwright').default;
} catch (_) {
  // Optional accessibility audit dependency
}

const keepEvidence = Boolean(process.argv[2]);
const evidenceDir = process.argv[2] || mkdtempSync(join(tmpdir(), 'wordcloud-acceptance-'));
const shotsDir = join(evidenceDir, 'screenshots');
mkdirSync(shotsDir, {recursive: true});

const url = process.env.WORDCLOUD_URL || 'http://127.0.0.1:8877/';
const browser = await chromium.launch({
  headless: process.env.HEADED !== '1',
  ...(process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : process.env.CI ? {} : {channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome'}),
});
const report = {url, checks: {}, axe: {}, screenshots: []};

async function shot(page, name) {
  const path = join(shotsDir, name);
  await page.screenshot({path, scale: 'css'});
  report.screenshots.push(path);
  return path;
}

async function runAxe(page) {
  if (!AxeBuilder) return null;
  const res = await new AxeBuilder({page}).analyze();
  return res.violations.map((v) => ({id: v.id, impact: v.impact, nodes: v.nodes.length, targets: v.nodes.map((node) => node.target)}));
}

try {
  // 1. Desktop (1440x960) Isolated Context: Boot, 4 Fixes, Persistence, Flow
  const context = await browser.newContext({viewport: {width: 1440, height: 960}, reducedMotion: 'reduce', acceptDownloads: true});
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !/favicon/i.test(msg.location()?.url || '')) {
      consoleErrors.push(`${msg.text()} (${msg.location()?.url || ''})`);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400 && new URL(res.url()).pathname !== '/favicon.ico') {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.goto(url);
  await page.locator('#stats').filter({hasText: '9,046'}).waitFor();

  const bootResources = await page.evaluate(() =>
    performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname)
  );
  const allowedBootLearning = new Set([
    '/learning/i18n.mjs',
    '/learning/lexical-policy.mjs',
    '/learning/trace-store.mjs',
    '/learning/core-relations.json',
    '/learning/gloss-overrides.json',
    '/learning/decks/curated-prototype.json',
  ]);
  assert.equal(
    bootResources.some((p) => /graph-senses\//.test(p) || (/learning\//.test(p) && !allowedBootLearning.has(p))),
    false,
    `Unexpected boot fetch: ${bootResources}`
  );
  report.checks.boot = {ok: true, resourceCount: bootResources.length};
  await shot(page, 'desktop-home.png');
  report.axe.home = await runAxe(page);

  // Curated theme entry -> aller + bilingual core-relation explanation + French context note parity
  await page.locator('[data-curated-id="406"]').click();
  await page.locator('.word-title').filter({hasText: 'aller'}).waitFor();
  await page.locator('[data-comparisons]').waitFor();
  assert.match(await page.locator('[data-comparisons]').textContent(), /aller 表示前往目的地/);
  await page.locator('#lang-toggle').click();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'fr');
  const frAllerText = await page.locator('#panel').innerText();
  assert.match(await page.locator('[data-comparisons]').textContent(), /vers ici, vers l’interlocuteur/);
  assert.equal(/[\u4e00-\u9fff]/.test(frAllerText), false, `CJK leaked in FR panel: ${frAllerText}`);
  await page.locator('[data-context-jump]').waitFor({state: 'visible'});
  await page.locator('[data-context-jump]').click();
  assert.match(await page.locator('.context-example[open]').innerText(), /met la personne en valeur/);
  await page.locator('[data-curated-id="11753"]').waitFor({state: 'hidden'}).catch(() => {});
  await page.locator('#reset').click();
  // Verify usage_note_fr on gens (5755) in FR mode and map filters
  await page.locator('[data-map-filter="level:A1"]').click();
  await page.locator('#stats').filter({hasText: /Niveau A1 · 1[\s.,]?093 mots/}).waitFor();
  await shot(page, 'desktop-filter-a1.png');
  assert.equal(await page.locator('[data-map-filter="curated"], [data-map-filter="roots"]').count(), 0);
  await page.locator('#lang-toggle').click();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-CN');
  assert.equal(await page.locator('[data-map-filter="curated"], [data-map-filter="roots"]').count(), 0);
  await page.locator('#reset').click();
  await page.locator('#stats').filter({hasText: '9,046'}).waitFor();
  report.checks.curatedEntriesAndExplanations = true;

  // Check usage_note_fr explicitly on gens in FR mode
  await page.locator('#search').fill('gens');
  await page.waitForFunction(() => document.querySelector('#search-results')?.getAttribute('aria-busy') === 'false');
  await page.locator('#search-results [data-node="5755"]').click();
  await page.locator('.word-title').filter({hasText: 'gens'}).waitFor();
  assert.match(await page.locator('#panel').innerText(), /gens 只用于复数/);
  await page.locator('#lang-toggle').click();
  const frGensText = await page.locator('#panel').innerText();
  assert.match(frGensText, /Note d’usage/i);
  assert.match(frGensText, /ne s’emploie qu’au pluriel/);
  assert.equal(/[\u4e00-\u9fff]/.test(frGensText), false, `CJK leaked in FR gens panel: ${frGensText}`);
  await page.locator('#lang-toggle').click();
  await page.locator('#reset').click();
  report.checks.frenchUsageNotesParity = true;

  // Verify in-app full sources & licenses dialog
  await page.locator('#legend-toggle').click();
  await page.locator('#notice-open').click();
  await page.locator('#notice-dialog').waitFor({state: 'visible'});
  const noticeText = await page.locator('#notice-dialog').innerText();
  for (const needle of ['FLELex', 'Lexique 4.00', 'Démonette 2.0', 'DBnary', 'CFDICT', 'RL-fr', 'ts-fsrs']) {
    assert(noticeText.includes(needle), `Missing attribution in notice-dialog: ${needle}`);
  }
  await page.locator('[data-notice-close]').click();
  await page.locator('#notice-dialog').waitFor({state: 'hidden'});
  report.checks.inAppNotice = true;

  // Verify two-way Chinese keyword search -> écrire
  await page.locator('#search').fill('写');
  await page.locator('#search-results [data-node="13871"]').waitFor({state: 'visible'});
  // Keyboard shortcut '/' -> focus #search, search chevaux -> enterFocus, Esc -> fitHome
  await page.locator('body').click({position: {x: 10, y: 100}});
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'search');
  await page.locator('#search').fill('chevaux');
  await page.waitForFunction(() => document.querySelector('#search-results')?.getAttribute('aria-busy') === 'false');
  await page.locator('#search').press('ArrowDown');
  const focusedText = await page.evaluate(() => document.activeElement?.textContent || '');
  assert.match(focusedText, /cheval/);
  await page.keyboard.press('Enter');
  await page.locator('.word-title').filter({hasText: 'cheval'}).waitFor();
  assert.match(await page.locator('#panel').innerText(), /来自词形检索：chevaux/);
  await page.locator('.word-meta [data-meta-slot]').filter({hasText: /阳性 · m\./}).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#panel').waitFor({state: 'hidden'});
  assert.equal(await page.locator('#search').inputValue(), '');
  report.checks.keyboardNav = true;

  // Fix 1 & Fix 2: écrire focus (.map-copy hidden, context-jump == '语境 · 1', opens BEL-RL-fr)
  await page.locator('#search').fill('écrire');
  await page.waitForFunction(() => document.querySelector('#search-results')?.getAttribute('aria-busy') === 'false');
  await page.locator('#search-results [data-node="13871"]').click();
  await page.locator('.word-title').filter({hasText: 'écrire'}).waitFor();
  await page.locator('[data-context-jump]').waitFor({state: 'visible'});
  assert.equal(await page.locator('[data-panel-more][open]').count(), 0, 'Expected secondary tools fold collapsed on fresh word');
  await shot(page, 'desktop-focus-ecrire.png');

  const mapCopyStyle = await page.evaluate(() => {
    const cs = getComputedStyle(document.querySelector('#map-copy'));
    return {opacity: cs.opacity, pointerEvents: cs.pointerEvents};
  });
  assert.equal(mapCopyStyle.opacity, '0', `Expected .map-copy opacity 0 in focus mode, got ${mapCopyStyle.opacity}`);
  assert.equal(mapCopyStyle.pointerEvents, 'none');

  const contextJumpText = await page.locator('[data-context-jump]').innerText();
  assert.equal(contextJumpText.trim(), '语境 · 1', `Expected 语境 · 1, got ${contextJumpText}`);
  await page.locator('[data-context-jump]').click();
  assert.match(await page.locator('.context-example[open]').innerText(), /appris à écrire/);
  assert.match(await page.locator('.context-example[open]').innerText(), /BEL-RL-fr 522/);
  // Verify Lexique attested forms fold (collapsed by default) & sentence-to-reader jump
  await page.locator('[data-forms-summary]').waitFor({state: 'visible'});
  await page.locator('[data-forms-summary]').click();
  await page.locator('[data-forms-slot] button').first().waitFor({state: 'visible'});
  assert.match(await page.locator('[data-forms-slot]').innerText(), /écrit/);
  await page.locator('.learner-example [data-read-text]').first().click();
  await page.locator('#reader-dialog').waitFor({state: 'visible'});
  await page.locator('[data-reader-close]').click();
  await page.locator('#reader-dialog').waitFor({state: 'hidden'});
  report.axe.panel = await runAxe(page);

  // Fix 3: #reset clears #search
  await page.locator('#reset').click();
  assert.equal(await page.locator('#search').inputValue(), '');
  assert.equal(await page.locator('#search-results').isVisible(), false);
  report.checks.fourFixes = {mapCopyHidden: true, contextJumpExact: contextJumpText.trim(), searchClearedOnReset: true};

  // Wave 4: Reader-style Patterns Explorer (zh + fr 0-CJK), rule highlighting on global map, and family batch-study
  await page.locator('#patterns-open').click();
  await page.locator('#patterns-dialog').waitFor({state: 'visible'});
  assert.match(await page.locator('#patterns-dialog').innerText(), /-tion/);
  await shot(page, 'desktop-patterns.png');
  report.axe.patterns = await runAxe(page);
  await page.locator('#patterns-dialog .pattern-cats button', {hasText: '动与副词'}).click();
  await page.locator('#patterns-dialog .pattern-pills button', {hasText: '形容词 + -ment'}).click();
  assert.match(await page.locator('#patterns-dialog .pattern-vocab-grid').innerText(), /lent → lentement|rapide → rapidement/);
  await page.locator('#patterns-dialog .pattern-cats button', {hasText: '前缀与避坑'}).click();
  await page.locator('#patterns-dialog .pattern-pills button', {hasText: '⚠ 防猜错'}).click();
  assert.match(await page.locator('#patterns-dialog').innerText(), /employer/);
  await page.locator('#patterns-dialog .pattern-pills button', {hasText: 're-'}).click();
  await page.locator('#patterns-dialog .pattern-card .primary-button').click();
  await page.locator('#patterns-dialog').waitFor({state: 'hidden'});
  await page.locator('#stats').filter({hasText: /规律 · re-/}).waitFor();
  await page.locator('#lang-toggle').click();
  await page.locator('#patterns-open').click();
  await page.locator('#patterns-dialog').waitFor({state: 'visible'});
  const frPatternsText = await page.locator('#patterns-dialog').innerText();
  assert.equal(/[\u4e00-\u9fff]/.test(frPatternsText), false, `CJK leaked in FR patterns dialog: ${frPatternsText}`);
  await page.locator('[data-patterns-close]').click();
  await page.locator('#lang-toggle').click();
  await page.locator('#reset').click();
  await page.locator('#search').fill('prendre');
  await page.waitForFunction(() => document.querySelector('#search-results')?.getAttribute('aria-busy') === 'false');
  await page.locator('#search-results [data-node="9997"]').click();
  await page.locator('.word-title').filter({hasText: 'prendre'}).waitFor();
  assert.match(await page.locator('.family-section').innerText(), /可按规律直推/);
  await page.locator('#reset').click();
  report.checks.patternsExplorerAndInsights = true;

  // Fix 4 & Complete Reading -> Lookup -> Favorite -> Open in Map flow
  await page.locator('#reader-open').click();
  await page.locator('#reader-dialog').waitFor({state: 'visible'});
  await page.locator('#reader-samples button', {hasText: 'A1'}).click();
  await page.locator('#reader-vocab .reader-vocab-item', {hasText: 'bus'}).waitFor();

  // Verify clickable elision prefix (l')
  await page.locator('#reader-passage .reader-token', {hasText: "l'"}).click();
  assert.match(await page.locator('#reader-card').innerText(), /定冠词省音/);

  const vocabText = await page.locator('#reader-vocab').innerText();
  assert.match(vocabText, /\bbus\b/);
  assert.doesNotMatch(vocabText, /boire/);
  assert.doesNotMatch(vocabText, /maïs/);
  assert.doesNotMatch(vocabText, /pendre/);

  await page.locator('#reader-passage .reader-token', {hasText: 'mais'}).click();
  assert.match(await page.locator('#reader-card').innerText(), /连词/);
  assert.match(await page.locator('#reader-card').innerText(), /但是；可是/);

  await page.locator('#reader-passage .reader-token', {hasText: 'pendant'}).click();
  assert.match(await page.locator('#reader-card').innerText(), /介词/);
  assert.match(await page.locator('#reader-card').innerText(), /在……期间/);

  await page.locator('#reader-samples button', {hasText: 'A2'}).click();
  await page.locator('#reader-vocab .reader-vocab-item', {hasText: 'musique'}).waitFor();
  await page.locator('#reader-passage .reader-token', {hasText: 'puis'}).click();
  assert.match(await page.locator('#reader-card').innerText(), /副词 \/ 连词/);
  await page.locator('#reader-passage .reader-token', {hasText: 'musique'}).click();
  await page.locator('#reader-card button', {hasText: '☆ 收藏学习'}).click();
  assert.match(await page.locator('#reader-card').innerText(), /★ 已收藏/);
  await shot(page, 'desktop-reader.png');
  report.axe.reader = await runAxe(page);

  await page.locator('#reader-card button', {hasText: '在词网中打开'}).click();
  await page.locator('#reader-dialog').waitFor({state: 'hidden'});
  await page.locator('.word-title').filter({hasText: 'musique'}).waitFor();
  assert.equal(await page.locator('#search').inputValue(), '');
  assert.match(await page.locator('[data-study-actions]').innerText(), /★ 已收藏/);
  report.checks.readerDisambiguationAndFlow = true;

  // Personal knowledge map: add personal word, add personal note, add personal link
  await page.locator('#add-open').click();
  await page.locator('#add-word').fill('zzmotaccept');
  await page.locator('#add-gloss').fill('测试个人词');
  await page.locator('#add-target').fill('jour');
  await page.locator('#add-relation').fill('验收关联');
  await page.locator('#add-form [type="submit"]').click();
  await page.locator('.word-title').filter({hasText: 'zzmotaccept'}).waitFor();
  assert.match(await page.locator('#panel').innerText(), /我的关系 · 1/);

  await page.locator('#panel [data-node="7199"]').click();
  await page.locator('.word-title').filter({hasText: 'jour'}).waitFor();
  if (await page.locator('[data-panel-more]:not([open])').count()) {
    await page.locator('[data-panel-more-summary]').click();
  }
  await page.locator('#panel-note-input').fill('记住搭配 au jour le jour');
  await page.locator('[data-save-note]').click();
  assert.match(await page.locator('[data-note-status]').innerText(), /笔记已保存/);
  await page.locator('[data-toggle-link]').click();
  await page.locator('[data-link-target]').fill('nuit');
  await page.locator('[data-link-reason]').fill('昼夜反义对比');
  await page.locator('[data-link-form] [type="submit"]').click();
  assert.match(await page.locator('#panel').innerText(), /昼夜反义对比/);

  // Study in-canvas flow -> #study-open opens classic #study-dialog, then '开始到期复习' enters minimal HUD + anti-spoiler review prompt
  await page.locator('#study-open').click();
  await page.locator('#study-dialog').waitFor({state: 'visible'});
  await page.locator('#study-dialog button', {hasText: '开始到期复习'}).click();
  await page.locator('#study-hud').waitFor({state: 'visible'});
  await page.locator('#study-review-prompt').waitFor({state: 'visible'});
  await page.locator('#panel').waitFor({state: 'hidden'});
  await page.locator('#study-review-prompt button', {hasText: '拼写练习'}).click();
  await page.locator('#study-review-prompt input[lang="fr"]').fill('musique');
  await page.locator('#study-review-prompt button', {hasText: '核对拼写'}).click();
  await page.locator('#panel-study-dock .study-dock-rate').first().waitFor();
  assert.match(await page.locator('#panel-study-dock .study-dock-verdict').innerText(), /拼写完全正确/);
  await page.locator('#panel').waitFor({state: 'visible'});
  await page.locator('#study-review-prompt').waitFor({state: 'hidden'});
  const ratingLabels = await page.locator('#panel-study-dock .study-dock-rate').allInnerTexts();
  assert.equal(ratingLabels.length, 4);
  assert(ratingLabels[0].includes('忘记') && ratingLabels[3].includes('轻松'), JSON.stringify(ratingLabels));
  await shot(page, 'desktop-study-review.png');

  await page.locator('#panel-study-dock .study-dock-rate').nth(2).click();
  await page.locator('#study-dialog').waitFor({state: 'visible'});
  assert.match(await page.locator('[data-study-status]').innerText(), /已保存 · 下次/);
  assert.match(await page.locator('[data-study-body]').innerText(), /今日已完成/);
  report.axe.study = await runAxe(page);
  await page.locator('[data-study-close]').click();

  // Persistence check across full reload (also verifies ?word= deep link survives reload)
  await page.reload();
  await page.locator('.word-title').filter({hasText: 'musique'}).waitFor();
  await page.locator('#reset').click();
  await page.locator('#stats').filter({hasText: '9,046'}).waitFor();
  await page.locator('#search').fill('zzmotaccept');
  await page.waitForFunction(() => document.querySelector('#search-results')?.getAttribute('aria-busy') === 'false');
  await page.locator('#search-results button').first().click();
  await page.locator('.word-title').filter({hasText: 'zzmotaccept'}).waitFor();
  assert.match(await page.locator('#panel').innerText(), /jour/);

  await page.locator('#panel [data-node="7199"]').click();
  await page.locator('.word-title').filter({hasText: 'jour'}).waitFor();
  assert.equal(await page.locator('#panel-note-input').inputValue(), '记住搭配 au jour le jour');
  assert.match(await page.locator('#panel').innerText(), /昼夜反义对比/);

  await page.locator('#study-open').click();
  await page.locator('#study-dialog').waitFor({state: 'visible'});
  assert.match(await page.locator('[data-study-body]').innerText(), /musique/);
  assert.match(await page.locator('[data-study-body]').innerText(), /zzmotaccept/);
  report.checks.persistenceAfterReload = true;

  // Export, invalid-data rejection, overwrite guard, wipe & restore
  await page.locator('#study-dialog .study-backup-details > summary').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#study-dialog button', {hasText: '导出备份'}).click(),
  ]);
  const backupPath = join(evidenceDir, 'exported-backup.json');
  await download.saveAs(backupPath);
  const exported = JSON.parse(readFileSync(backupPath, 'utf8'));
  assert.equal(exported.app, 'wordcloud');
  assert.equal(exported.version, 1);
  assert(exported.study['musique|NOM']?.card, 'Missing FSRS card in backup');
  assert.equal(exported.personal.notes['jour|NOM'], '记住搭配 au jour le jour');
  assert(exported.personal.nodes.some((n) => n.word === 'zzmotaccept'));

  const badJsonPath = join(evidenceDir, 'bad.json');
  const wrongVerPath = join(evidenceDir, 'wrong-version.json');
  writeFileSync(badJsonPath, '{not valid json');
  writeFileSync(wrongVerPath, JSON.stringify({app: 'other', version: 1, study: {}, personal: {nodes: [], edges: []}}));

  const fileInput = page.locator('#study-dialog input[type="file"]');
  const restoreBtn = page.locator('#study-dialog button', {hasText: '恢复此备份'});
  await fileInput.setInputFiles(badJsonPath);
  await page.locator('[data-study-status]').filter({hasText: /备份无法读取或版本不兼容/}).waitFor();
  assert.equal(await restoreBtn.isDisabled(), true);

  await fileInput.setInputFiles(wrongVerPath);
  await page.locator('[data-study-status]').filter({hasText: /备份无法读取或版本不兼容/}).waitFor();
  assert.equal(await restoreBtn.isDisabled(), true);

  const cleanContext = await browser.newContext({viewport: {width: 1440, height: 960}, reducedMotion: 'reduce', acceptDownloads: true});
  const cleanPage = await cleanContext.newPage();
  cleanPage.on('pageerror', (err) => pageErrors.push(err.message));
  await cleanPage.goto(url);
  await cleanPage.locator('#stats').filter({hasText: '9,046'}).waitFor();
  await cleanPage.locator('#study-open').click();
  await cleanPage.locator('#study-dialog').waitFor({state: 'visible'});
  await cleanPage.locator('#study-dialog .study-backup-details > summary').click();
  const cleanInput = cleanPage.locator('#study-dialog input[type="file"]');
  const cleanRestore = cleanPage.locator('#study-dialog button', {hasText: '恢复此备份'});
  await cleanInput.setInputFiles(backupPath);
  await cleanPage.locator('[data-study-status]').filter({hasText: /备份校验通过/}).waitFor();
  assert.equal(await cleanRestore.isDisabled(), false);

  await cleanRestore.click();
  await cleanPage.locator('[data-study-status]').filter({hasText: /请先点击“导出备份”/}).waitFor();

  const [preDownload] = await Promise.all([
    cleanPage.waitForEvent('download'),
    cleanPage.locator('#study-dialog button', {hasText: '导出备份'}).click(),
  ]);
  await preDownload.path();
  await cleanRestore.click();
  await cleanPage.locator('[data-study-status]').filter({hasText: /已恢复备份/}).waitFor();

  // Re-select backup and verify mergeBackup preserves local progress alongside imported backup
  await cleanInput.setInputFiles(backupPath);
  await cleanPage.locator('[data-study-status]').filter({hasText: /备份校验通过/}).waitFor();
  await cleanPage.locator('#study-dialog button', {hasText: '合并导入（保留双端进度）'}).click();
  await cleanPage.locator('[data-study-status]').filter({hasText: /已合并/}).waitFor();

  assert.match(await cleanPage.locator('[data-study-body]').innerText(), /musique/);
  assert.match(await cleanPage.locator('[data-study-body]').innerText(), /zzmotaccept/);
  await cleanPage.locator('#study-dialog button', {hasText: '在全图显示学习标记'}).click();
  await cleanPage.locator('#study-dialog').waitFor({state: 'hidden'});
  await cleanPage.locator('#map-filter').waitFor({state: 'visible'});
  await cleanPage.locator('#map-filter').click();
  assert.equal(await cleanPage.locator('#map-filter').getAttribute('aria-pressed'), 'true');
  await cleanPage.locator('#map-filter').click();
  assert.equal(await cleanPage.locator('#map-filter').getAttribute('aria-pressed'), 'false');
  await cleanPage.locator('#search').fill('jour');
  await cleanPage.waitForFunction(() => document.querySelector('#search-results')?.getAttribute('aria-busy') === 'false');
  await cleanPage.locator('#search-results [data-node="7199"]').click();
  assert.equal(await cleanPage.locator('#panel-note-input').inputValue(), '记住搭配 au jour le jour');
  await cleanPage.locator('#search').fill('prendre');
  await cleanPage.waitForFunction(() => document.querySelector('#search-results')?.getAttribute('aria-busy') === 'false');
  await cleanPage.locator('#search-results [data-node="9997"]').click();
  await cleanPage.locator('.word-title').filter({hasText: 'prendre'}).waitFor();
  await cleanPage.locator('[data-study-family]').click();
  await cleanPage.locator('[data-study-family].is-active').waitFor();
  await cleanPage.locator('.speech-status').filter({hasText: /已将本族/}).waitFor();
  report.checks.backupExportRejectRestore = true;

  // Unified Daily Learning (15-word curated prototype) + Personal Knowledge Map (trace-store)
  await cleanPage.locator('#reset').click();
  await cleanPage.locator('#daily-list-open').click();
  await cleanPage.locator('#study-dialog').waitFor({state: 'visible'});
  await cleanPage.locator('#study-dialog .primary-button', {hasText: '开始学习'}).click();
  await cleanPage.locator('#study-dialog').waitFor({state: 'hidden'});
  await cleanPage.locator('.word-title').filter({hasText: 'avoir'}).waitFor();
  await cleanPage.locator('#panel-daily-nav .panel-daily-step').filter({hasText: /1\/15/}).waitFor();
  await cleanPage.locator('#daily-list-card.is-collapsed .daily-list-pill-btn').waitFor({state: 'visible'});
  assert.match(await cleanPage.locator('#panel').innerText(), /常见错误与正确表达/);
  // Mark avoir done -> advances to aller (2/15) without forcing FSRS
  await cleanPage.locator('#panel-daily-nav .panel-daily-done-btn').click();
  await cleanPage.locator('.word-title').filter({hasText: 'aller'}).waitFor();
  await cleanPage.locator('#panel-daily-nav .panel-daily-step').filter({hasText: /2\/15/}).waitFor();
  // Return to global map and verify 已点亮 filter + trace controls in #legend-body
  await cleanPage.locator('#reset').click();
  await cleanPage.locator('[data-map-filter="traced"]').click();
  await cleanPage.locator('#stats').filter({hasText: /已点亮 1 词/}).waitFor();
  await cleanPage.locator('#legend-toggle').click();
  await cleanPage.locator('#trace-show-toggle').waitFor({state: 'visible'});
  await cleanPage.locator('#trace-lookup-toggle').waitFor({state: 'visible'});
  await cleanPage.locator('#trace-clear-btn').click();
  assert.match(await cleanPage.locator('#trace-clear-btn').innerText(), /确认清除/);
  await cleanPage.locator('#trace-clear-btn').click();
  await cleanPage.locator('#trace-clear-status').filter({hasText: /已清除探索痕迹/}).waitFor();
  report.checks.unifiedDailyAndTraceMap = true;

  await cleanContext.close();
  await context.close();

  const rectsOverlap = (a, b, pad = 0) => Boolean(
    a && b && a.x < b.x + b.w - pad && a.x + a.w - pad > b.x && a.y < b.y + b.h - pad && a.y + a.h - pad > b.y
  );

  const attachErrorListeners = (targetPage) => {
    targetPage.on('console', (msg) => {
      if (msg.type() === 'error' && !/favicon/i.test(msg.location()?.url || '')) {
        consoleErrors.push(`${msg.text()} (${msg.location()?.url || ''})`);
      }
    });
    targetPage.on('pageerror', (err) => pageErrors.push(err.message));
    targetPage.on('response', (res) => {
      if (res.status() >= 400 && new URL(res.url()).pathname !== '/favicon.ico') {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });
  };

  const inspectLayout = (targetPage) => targetPage.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || el.classList.contains('hidden')) return null;
      const r = el.getBoundingClientRect();
      return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom)};
    };
    const buttons = [...document.querySelectorAll('.topbar-actions button')]
      .filter((b) => getComputedStyle(b).display !== 'none' && !b.classList.contains('hidden'))
      .map((b) => {
        const r = b.getBoundingClientRect();
        return {id: b.id, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), scrollW: Math.round(b.scrollWidth), clientW: Math.round(b.clientWidth)};
      });
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      topbar: box('.topbar'),
      brand: box('.brand'),
      search: box('.searchbox'),
      actions: box('.topbar-actions'),
      stats: box('#stats'),
      legend: box('#legend'),
      focusBar: box('#focus-bar'),
      focusBack: box('#focus-back'),
      focusLegend: box('#focus-legend'),
      panel: box('#panel'),
      panelClose: box('#panel-close'),
      sheetToggle: box('#panel-sheet-toggle'),
      sheetPeek: box('#panel-sheet-peek'),
      addBtn: box('#add-open'),
      zoomIn: box('#zoom-in'),
      zoomControls: box('.zoom-controls'),
      buttons,
    };
  });

  // 2. Mobile Matrix: 360x780 & 390x844 across zh / fr
  report.checks.mobileMatrix = [];
  for (const vp of [{name: '360x780', width: 360, height: 780}, {name: '390x844', width: 390, height: 844}]) {
    for (const lang of ['zh', 'fr']) {
      const mobileCtx = await browser.newContext({
        viewport: {width: vp.width, height: vp.height},
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
        reducedMotion: 'reduce',
      });
      const mPage = await mobileCtx.newPage();
      attachErrorListeners(mPage);
      const targetUrl = new URL(lang === 'zh' ? '' : `?lang=${lang}`, url).toString();
      await mPage.goto(targetUrl);
      await mPage.locator('#stats').filter({hasText: /9[.,\s]?046/}).waitFor();

      const home = await inspectLayout(mPage);
      assert(home.scrollWidth <= home.innerWidth, `${vp.name}-${lang} home overflow: ${JSON.stringify(home)}`);
      assert(!rectsOverlap(home.brand, home.actions), `${vp.name}-${lang} brand overlaps actions`);
      assert.equal(new Set(home.buttons.map((b) => b.top)).size, 1, `${vp.name}-${lang} topbar wrapped`);
      assert.deepEqual(home.buttons.filter((b) => b.scrollW > b.clientW + 1), [], `${vp.name}-${lang} button clipped`);
      assert(!rectsOverlap(home.legend, home.addBtn), `${vp.name}-${lang} legend overlaps addBtn`);
      if (lang !== 'zh') {
        const uiText = await mPage.evaluate(() => document.querySelector('.topbar').innerText + ' ' + document.querySelector('#stats').innerText);
        assert.equal(/[\u4e00-\u9fff]/.test(uiText), false, `${vp.name}-${lang} CJK leaked on home: ${uiText}`);
      }
      if (vp.width === 390 && lang === 'zh') await shot(mPage, 'mobile-home.png');

      // Pinch zoom + single-finger lift handoff + focus sheet tests on 390x844 zh
      if (vp.width === 390 && lang === 'zh') {
        const cdp = await mobileCtx.newCDPSession(mPage);
        const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
        const frames = () => mPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const beforePinch = await mPage.locator('#stage').evaluate((el) => el.toDataURL());
        await touch('touchStart', [{x: 130, y: 380, id: 1}, {x: 260, y: 380, id: 2}]);
        await touch('touchMove', [{x: 90, y: 380, id: 1}, {x: 300, y: 380, id: 2}]);
        await touch('touchEnd', [{x: 300, y: 380, id: 2}]);
        await frames();
        const afterPinch = await mPage.locator('#stage').evaluate((el) => el.toDataURL());
        assert.notEqual(afterPinch, beforePinch, 'pinch zoom did not alter canvas');
        // Continue panning with the single remaining finger (id: 1) without lifting it first
        await touch('touchMove', [{x: 185, y: 445, id: 1}]);
        await touch('touchEnd', []);
        await frames();
        const afterFollowPan = await mPage.locator('#stage').evaluate((el) => el.toDataURL());
        assert.notEqual(afterFollowPan, afterPinch, 'single-finger lift after pinch broke panning');

        await mPage.locator('#family-start').click();
        await mPage.locator('.word-title').filter({hasText: 'lent'}).waitFor();
        await shot(mPage, 'mobile-focus-lent.png');
      }

      // Open écrire focus via deep link & test sheet bar layout + 3-state transitions
      const focusUrl = new URL(lang === 'zh' ? '?word=écrire' : `?lang=${lang}&word=écrire`, url).toString();
      await mPage.goto(focusUrl);
      await mPage.locator('.word-title').filter({hasText: 'écrire'}).waitFor();
      await mPage.locator('.sense-section').waitFor();
      const focus = await inspectLayout(mPage);
      assert(focus.scrollWidth <= focus.innerWidth, `${vp.name}-${lang} focus overflow`);
      assert(!rectsOverlap(focus.panelClose, focus.sheetPeek), `${vp.name}-${lang} #panel-close overlaps #panel-sheet-peek`);
      assert(!rectsOverlap(focus.panelClose, focus.sheetToggle), `${vp.name}-${lang} #panel-close overlaps #panel-sheet-toggle`);

      if (vp.width === 360 && lang === 'zh') {
        assert.equal(await mPage.locator('#panel').getAttribute('data-sheet'), 'half');
        await mPage.locator('#panel-sheet-toggle').click();
        assert.equal(await mPage.locator('#panel').getAttribute('data-sheet'), 'expanded');
        await mPage.locator('#panel-sheet-toggle').click();
        assert.equal(await mPage.locator('#panel').getAttribute('data-sheet'), 'half');
        await mPage.locator('#panel-sheet-peek').click();
        assert.equal(await mPage.locator('#panel').getAttribute('data-sheet'), 'peek');
        await mPage.locator('#panel-sheet-peek').click();
        assert.equal(await mPage.locator('#panel').getAttribute('data-sheet'), 'half');
        // Blank canvas tap collapses half -> peek without leaving focus
        await mPage.mouse.click(315, 175);
        assert.equal(await mPage.locator('#panel').getAttribute('data-sheet'), 'peek');
        assert.equal(await mPage.locator('.word-title').innerText(), 'écrire');
        // Drag grip upward: peek -> half -> expanded
        const dragSheet = async (deltaY) => {
          const barBox = await mPage.locator('#panel-sheet-toggle').boundingBox();
          const sx = Math.round(barBox.x + barBox.width / 2);
          const sy = Math.round(barBox.y + barBox.height / 2);
          await mPage.mouse.move(sx, sy);
          await mPage.mouse.down();
          await mPage.mouse.move(sx, sy + deltaY, {steps: 8});
          await mPage.mouse.up();
        };
        await dragSheet(-240);
        assert.equal(await mPage.locator('#panel').getAttribute('data-sheet'), 'half');
        await dragSheet(-260);
        assert.equal(await mPage.locator('#panel').getAttribute('data-sheet'), 'expanded');
        await dragSheet(260);
        assert.equal(await mPage.locator('#panel').getAttribute('data-sheet'), 'half');
      }

      if (lang !== 'zh') {
        const panelTxt = await mPage.locator('#panel').innerText();
        assert.equal(/[\u4e00-\u9fff]/.test(panelTxt), false, `${vp.name}-${lang} CJK leaked in panel`);
      }

      await mPage.locator('#reader-open').click();
      await mPage.locator('#reader-vocab .reader-vocab-item').first().waitFor();
      const readerOverflow = await mPage.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        splitCols: getComputedStyle(document.querySelector('#reader-dialog .reader-split')).gridTemplateColumns,
      }));
      assert(readerOverflow.scrollWidth <= readerOverflow.innerWidth, `${vp.name}-${lang} reader overflow`);
      assert.equal(readerOverflow.splitCols.split(/\s+/).length, 1, `${vp.name}-${lang} mobile reader not single-col`);
      if (vp.width === 390 && lang === 'zh') await shot(mPage, 'mobile-reader.png');
      await mPage.locator('[data-reader-close]').click();

      report.checks.mobileMatrix.push({profile: `${vp.name}-${lang}`, ok: true});
      await mobileCtx.close();
    }
  }

  // 3. Tablet Matrix: 768x1024, 820x1180, 1024x768 (touch enabled)
  report.checks.tabletMatrix = [];
  for (const vp of [
    {name: '768x1024', width: 768, height: 1024, portrait: true},
    {name: '820x1180', width: 820, height: 1180, portrait: true},
    {name: '1024x768', width: 1024, height: 768, portrait: false},
  ]) {
    for (const lang of ['zh', 'fr']) {
      const tabletCtx = await browser.newContext({
        viewport: {width: vp.width, height: vp.height},
        hasTouch: true,
        isMobile: false,
        deviceScaleFactor: 2,
        reducedMotion: 'reduce',
      });
      const tPage = await tabletCtx.newPage();
      attachErrorListeners(tPage);

      const homeUrl = new URL(lang === 'zh' ? '' : `?lang=${lang}`, url).toString();
      await tPage.goto(homeUrl);
      await tPage.locator('#stats').filter({hasText: /9[.,\s]?046/}).waitFor();
      const home = await inspectLayout(tPage);
      assert(home.scrollWidth <= home.innerWidth, `${vp.name}-${lang} tablet home overflow`);
      assert.equal(new Set(home.buttons.map((b) => b.top)).size, 1, `${vp.name}-${lang} tablet topbar wrapped`);
      assert(!rectsOverlap(home.brand, home.search), `${vp.name}-${lang} brand overlaps search`);
      assert(!rectsOverlap(home.search, home.actions), `${vp.name}-${lang} search overlaps actions`);

      const focusUrl = new URL(lang === 'zh' ? '?word=écrire' : `?lang=${lang}&word=écrire`, url).toString();
      await tPage.goto(focusUrl);
      await tPage.locator('.word-title').filter({hasText: 'écrire'}).waitFor();
      await tPage.locator('.sense-section').waitFor();
      await tPage.waitForTimeout(300);

      const focus = await inspectLayout(tPage);
      assert(focus.scrollWidth <= focus.innerWidth, `${vp.name}-${lang} tablet focus overflow`);
      assert(!rectsOverlap(focus.focusLegend, focus.panel), `${vp.name}-${lang} focusLegend overlaps panel`);
      assert(!rectsOverlap(focus.focusLegend, focus.addBtn), `${vp.name}-${lang} focusLegend overlaps addBtn`);
      assert(!rectsOverlap(focus.focusLegend, focus.zoomControls), `${vp.name}-${lang} focusLegend overlaps zoomControls`);
      assert(!rectsOverlap(focus.focusLegend, focus.stats), `${vp.name}-${lang} focusLegend overlaps stats`);
      assert(!rectsOverlap(focus.focusBar, focus.panel), `${vp.name}-${lang} focusBar overlaps panel`);
      assert(!rectsOverlap(focus.focusBar, focus.stats), `${vp.name}-${lang} focusBar overlaps stats`);
      assert(!rectsOverlap(focus.addBtn, focus.panel), `${vp.name}-${lang} addBtn overlaps panel`);
      assert(focus.zoomIn.w >= 40 && focus.zoomIn.h >= 40, `${vp.name}-${lang} zoomIn too small: ${JSON.stringify(focus.zoomIn)}`);
      assert(focus.focusBack.w >= 38 && focus.focusBack.h >= 38, `${vp.name}-${lang} focusBack too small: ${JSON.stringify(focus.focusBack)}`);
      assert(focus.panelClose.w >= 40 && focus.panelClose.h >= 40, `${vp.name}-${lang} panelClose too small: ${JSON.stringify(focus.panelClose)}`);
      assert(focus.addBtn.w >= 44 && focus.addBtn.h >= 44, `${vp.name}-${lang} addBtn too small: ${JSON.stringify(focus.addBtn)}`);
      if (lang === 'zh') await shot(tPage, `tablet-${vp.name}-focus.png`);

      await tPage.locator('#reader-open').click();
      await tPage.locator('#reader-vocab .reader-vocab-item').first().waitFor();
      const splitCols = await tPage.evaluate(() => getComputedStyle(document.querySelector('#reader-dialog .reader-split')).gridTemplateColumns);
      if (vp.portrait) {
        assert.equal(splitCols.split(/\s+/).length, 1, `${vp.name}-${lang} portrait tablet reader should be 1 col, got ${splitCols}`);
      } else {
        assert.equal(splitCols.split(/\s+/).length, 2, `${vp.name}-${lang} landscape tablet reader should be 2 cols, got ${splitCols}`);
      }
      await tPage.locator('[data-reader-close]').click();

      report.checks.tabletMatrix.push({profile: `${vp.name}-${lang}`, zoomIn: `${focus.zoomIn.w}x${focus.zoomIn.h}`, ok: true});
      await tabletCtx.close();
    }
  }

  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(failedRequests, [], `Failed requests: ${failedRequests.join('; ')}`);
  report.checks.zeroErrors = true;
} finally {
  await browser.close();
  if (keepEvidence) {
    writeFileSync(join(evidenceDir, 'acceptance-report.json'), JSON.stringify(report, null, 2));
  } else {
    rmSync(evidenceDir, {recursive: true, force: true});
  }
}
console.log(JSON.stringify(report, null, 2));
