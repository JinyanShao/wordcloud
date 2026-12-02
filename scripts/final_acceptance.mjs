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
const browser = await chromium.launch({channel: 'chrome', headless: process.env.HEADED !== '1'});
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
  assert.equal(bootResources.some((p) => /learning\/|graph-senses\//.test(p)), false, `Unexpected boot fetch: ${bootResources}`);
  report.checks.boot = {ok: true, resourceCount: bootResources.length};
  await shot(page, 'desktop-home.png');
  report.axe.home = await runAxe(page);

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
  assert.match(await page.locator('.word-meta').innerText(), /阳性 · m\./);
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
  // Verify Lexique attested forms row & sentence-to-reader jump
  await page.locator('[data-forms-slot] button').first().waitFor({state: 'visible'});
  assert.match(await page.locator('[data-forms-slot]').innerText(), /écrit/);
  await page.locator('.learner-example [data-read-text]').first().click();
  await page.locator('#reader-dialog').waitFor({state: 'visible'});
  await page.locator('[data-reader-close]').click();
  await page.locator('#reader-dialog').waitFor({state: 'hidden'});
  await shot(page, 'desktop-focus-ecrire.png');
  report.axe.panel = await runAxe(page);

  // Fix 3: #reset clears #search
  await page.locator('#reset').click();
  assert.equal(await page.locator('#search').inputValue(), '');
  assert.equal(await page.locator('#search-results').isVisible(), false);
  report.checks.fourFixes = {mapCopyHidden: true, contextJumpExact: contextJumpText.trim(), searchClearedOnReset: true};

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
  await page.locator('#panel-note-input').fill('记住搭配 au jour le jour');
  await page.locator('[data-save-note]').click();
  assert.match(await page.locator('[data-note-status]').innerText(), /笔记已保存/);
  await page.locator('[data-toggle-link]').click();
  await page.locator('[data-link-target]').fill('nuit');
  await page.locator('[data-link-reason]').fill('昼夜反义对比');
  await page.locator('[data-link-form] [type="submit"]').click();
  assert.match(await page.locator('#panel').innerText(), /昼夜反义对比/);

  // Study FSRS review on musique -> test Cloze spelling toggle + rate '3. 记得'
  await page.locator('#study-open').click();
  await page.locator('#study-dialog').waitFor({state: 'visible'});
  await page.locator('#study-dialog button', {hasText: '开始到期复习'}).click();
  await page.locator('#study-dialog button', {hasText: '切换：语境拼写'}).click();
  await page.locator('#study-dialog input[lang="fr"]').fill('musique');
  await page.locator('#study-dialog button', {hasText: '核对拼写并显示答案'}).click();
  await page.locator('.study-ratings button').first().waitFor();
  assert.match(await page.locator('.study-answer').innerText(), /拼写完全正确/);
  const ratingLabels = await page.locator('.study-ratings button').allInnerTexts();
  assert.equal(ratingLabels.length, 4);
  assert(ratingLabels[0].includes('忘记') && ratingLabels[3].includes('轻松'), JSON.stringify(ratingLabels));
  await shot(page, 'desktop-study-review.png');
  report.axe.study = await runAxe(page);

  await page.locator('.study-ratings button').nth(2).click();
  assert.match(await page.locator('[data-study-status]').innerText(), /已保存 · 下次/);
  await page.locator('[data-study-close]').click();

  // Persistence check across full reload
  await page.reload();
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
  assert.match(await page.locator('[data-study-body]').innerText(), /musique/);
  assert.match(await page.locator('[data-study-body]').innerText(), /zzmotaccept/);
  report.checks.persistenceAfterReload = true;

  // Export, invalid-data rejection, overwrite guard, wipe & restore
  await page.locator('#study-dialog button', {hasText: '备份与恢复'}).click();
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
  await cleanPage.locator('#study-dialog button', {hasText: '备份与恢复'}).click();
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

  await cleanPage.locator('#study-dialog button', {hasText: '返回我的学习'}).click();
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
  report.checks.backupExportRejectRestore = true;

  await cleanContext.close();
  await context.close();

  // 2. Mobile (390x844) Layout & Overflow Check
  const mobileCtx = await browser.newContext({...devices['iPhone 13'], viewport: {width: 390, height: 844}, reducedMotion: 'reduce'});
  const mPage = await mobileCtx.newPage();
  mPage.on('console', (msg) => {
    if (msg.type() === 'error' && !/favicon/i.test(msg.location()?.url || '')) {
      consoleErrors.push(`${msg.text()} (${msg.location()?.url || ''})`);
    }
  });
  mPage.on('pageerror', (err) => pageErrors.push(err.message));
  mPage.on('response', (res) => {
    if (res.status() >= 400 && new URL(res.url()).pathname !== '/favicon.ico') {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  await mPage.goto(url);
  await mPage.locator('#stats').filter({hasText: '9,046'}).waitFor();
  const homeOverflow = await mPage.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert(homeOverflow.scrollWidth <= homeOverflow.innerWidth, JSON.stringify(homeOverflow));
  await shot(mPage, 'mobile-home.png');

  await mPage.locator('#family-start').click();
  await mPage.locator('.word-title').filter({hasText: 'lent'}).waitFor();
  const panelOverflow = await mPage.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert(panelOverflow.scrollWidth <= panelOverflow.innerWidth, JSON.stringify(panelOverflow));
  await shot(mPage, 'mobile-focus-lent.png');

  await mPage.locator('#reader-open').click();
  await mPage.locator('#reader-vocab .reader-vocab-item').first().waitFor();
  await shot(mPage, 'mobile-reader.png');
  await mPage.locator('[data-reader-close]').click();

  report.checks.mobile = {homeOverflow, panelOverflow};
  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(failedRequests, [], `Failed requests: ${failedRequests.join('; ')}`);
  report.checks.zeroErrors = true;
  await mobileCtx.close();
} finally {
  await browser.close();
  if (keepEvidence) {
    writeFileSync(join(evidenceDir, 'acceptance-report.json'), JSON.stringify(report, null, 2));
  } else {
    rmSync(evidenceDir, {recursive: true, force: true});
  }
}
console.log(JSON.stringify(report, null, 2));
