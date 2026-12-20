import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const deps = process.env.WORDCLOUD_TRIAL_DEPS;
const {chromium,devices} = createRequire(deps ? deps+'/_' : import.meta.url)('playwright');
const evidence = process.argv[2] || '/tmp/wordcloud-learning-acceptance';
const browser = await chromium.launch({channel:'chrome',headless:process.env.HEADED !== '1'});
const url = process.env.WORDCLOUD_URL || 'http://127.0.0.1:8877/';
const report = {chrome:browser.version(),devices:[]};
mkdirSync(evidence,{recursive:true});
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const cases = {
  écrivent:['écrire'],ecrivent:['écrire'],sommes:['être','somme','sommer'],
  prenaient:['prendre'],heureuses:['heureux'],chevaux:['cheval'],suis:['être','suivre'],
  avions:['avoir','avion'],livres:['livre','livrer'],
};
async function loadResults(page,word) {
  await page.locator('#search').fill(word);
  await page.waitForFunction(()=>document.querySelector('#search-results').getAttribute('aria-busy')==='false');
}
async function focus(page,word,id) {
  await page.locator('#search').fill(word);
  await page.locator(`#search-results [data-node="${id}"]`).click();
  await page.locator('.word-title').filter({hasText:word}).waitFor();
}
try {
  for (const [profile,options] of Object.entries({
    desktop:{viewport:{width:1440,height:960}},mobile:devices['iPhone 13'],
  })) {
    const page = await browser.newPage({...options,reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      const real = SpeechSynthesis.prototype.speak;
      SpeechSynthesis.prototype.speak = function (utterance) {
        window.voiceTest = {lang:utterance.lang,local:utterance.voice?.localService,text:utterance.text};
        for (const name of ['start','end','error']) {
          utterance.addEventListener(name,event=>{window.voiceTest[name]=event.error || true;});
        }
        return real.call(this,utterance);
      };
    });
    await page.goto(url);
    await page.locator('#stats').filter({hasText:'9,046'}).waitFor();
    const boot = await page.evaluate(()=>[performance.getEntriesByType('navigation')[0],...performance.getEntriesByType('resource')]
      .filter(asset=>asset.decodedBodySize).map(asset=>({path:new URL(asset.name).pathname,bytes:asset.transferSize})));
    const allowedBootLearning = new Set([
      '/learning/i18n.mjs',
      '/learning/lexical-policy.mjs',
      '/learning/trace-store.mjs',
      '/learning/core-relations.json',
      '/learning/gloss-overrides.json',
      '/learning/decks/curated-prototype.json',
    ]);
    assert.equal(
      boot.some(asset=>/graph-senses\//.test(asset.path) || (/learning\//.test(asset.path) && !allowedBootLearning.has(asset.path))),
      false,
      `Unexpected boot fetch: ${JSON.stringify(boot.map(a=>a.path))}`
    );
    const overview = hash(await page.screenshot({path:join(evidence,profile+'-overview.png'),scale:'css'}));
    const results = {};
    for (const [word,lemmas] of Object.entries(cases)) {
      await loadResults(page,word);
      const entries = await page.locator('#search-results button').allTextContents();
      for (const lemma of lemmas) assert(entries.some(row=>row.includes('→ '+lemma)),[word,lemma,entries]);
      results[word]=entries.filter(entry=>entry.includes('→'));
    }
    await loadResults(page,'sommes');
    await page.screenshot({path:join(evidence,profile+'-forms.png'),scale:'css'});
    await page.locator('#search').press('Enter');
    assert.equal(await page.locator('#panel').isVisible(),false);
    assert.equal(await page.locator('#search-results button').first().evaluate(el=>el===document.activeElement),true);
    await page.locator('#search-results button').first().press('Escape');
    assert.equal(await page.locator('#search-results').isVisible(),false);

    await loadResults(page,'zzorfaxent');
    assert.match(await page.locator('#search-results').innerText(),/没有找到/);
    await focus(page,'écrire',13871);
    assert.match(await page.locator('.family-section').innerText(),/écriture/);
    assert(await page.locator('.family-section .relation-gloss').count() > 0);
    await page.locator('[data-context-jump]').click();
    assert.match(await page.locator('.context-example[open]').innerText(),/appris à écrire|BEL-RL-fr 522/);
    assert.match(await page.locator('.context-example[open]').innerText(),/真实语料摘录/);
    assert.match(await page.locator('.context-example[open]').innerText(),/教学改写（AI 辅助）/);
    await page.screenshot({path:join(evidence,profile+'-context.png'),scale:'css'});
    await page.getByRole('button',{name:'听法语发音'}).click();
    await page.waitForFunction(()=>window.voiceTest?.end||window.voiceTest?.error,undefined,{timeout:10000});
    const voice = await page.evaluate(()=>window.voiceTest);
    assert(voice.start && voice.end && !voice.error,JSON.stringify(voice));
    assert.match(voice.lang,/^fr/);
    assert.equal(voice.local,true);

    await page.locator('#focus-back').click();
    await page.locator('#family-start').click();
    await page.locator('[data-family="lentement"]').click();
    assert.equal(await page.locator('.word-title').innerText(),'lentement');
    await page.locator('#focus-back').click();
    await page.locator('#add-open').click();
    await page.locator('#add-word').fill('zzmotpersonnel');
    await page.locator('#add-gloss').fill('个人笔记');
    await page.locator('#add-target').fill('jour');
    await page.locator('#add-form [type=submit]').click();
    assert.match(await page.locator('#panel-content').innerText(),/我的关系/);
    await page.reload();
    await page.locator('#search').fill('zzmot');
    await page.locator('#search-results button').first().click();
    assert.equal(await page.locator('.word-title').innerText(),'zzmotpersonnel');
    assert.deepEqual(errors,[]);
    report.devices.push({profile,overview,boot,results,voice});
    await page.close();
  }

  const fallback = await browser.newPage();
  await fallback.addInitScript(()=>{SpeechSynthesis.prototype.getVoices=()=>[];});
  await fallback.goto(url);
  await focus(fallback,'jour',7199);
  await fallback.getByRole('button',{name:'听法语发音'}).click();
  assert.match(await fallback.locator('[data-speech-status]').innerText(),/暂无法语本地语音/);
  await fallback.route('**/learning/forms/*.json*',route=>route.fulfill({status:503}));
  await fallback.locator('#search').fill('chevaux');
  await fallback.getByText(/词形索引暂不可用/).waitFor();
  await focus(fallback,'écrire',13871);
  report.fallback = 'no French voice and form-index failure handled';
} finally {
  await browser.close();
  writeFileSync(join(evidence,'browser-checks.json'),JSON.stringify(report,null,2));
}
