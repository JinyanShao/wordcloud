import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const deps = process.env.WORDCLOUD_TRIAL_DEPS;
const {chromium,devices} = deps ? createRequire(deps+'/_')('playwright') : createRequire(import.meta.url)('playwright');
const evidence = process.argv[2] || '/tmp/wordcloud-original-map-evidence';
mkdirSync(evidence,{recursive:true});
const browser = await chromium.launch({channel:'chrome'});
const origins = {before:'http://127.0.0.1:8878/',after:'http://127.0.0.1:8877/'};
const presets = {desktop:{viewport:{width:1440,height:960}},mobile:devices['iPhone 13']};
const report = {chrome:browser.version(),runs:[],checks:[],scenes:{}};
const checkOnly = process.env.WORDCLOUD_CHECK_ONLY === '1';
const queries = ['écrire','ecrire','jour','a','re','ment','fin','mère','porte','introuvable-z','lent'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const frames = page => page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const title = page => page.locator('#panel-content .word-title');

async function open(page, query, id) {
  await page.locator('#search').fill(query);
  await page.locator('#search-results [data-node="'+id+'"]').click();
}
async function stats(page) {
  return page.locator('#stats').innerText();
}
async function verifyFlow(page, cdp, device, variant) {
  const shot = async name => hash(await page.screenshot({path:join(evidence,variant+'-'+name+'-'+device+'.png'),scale:'css'}));
  const canvasImage = () => page.locator('#stage').evaluate(el=>el.toDataURL());
  await frames(page);
  const full = await shot('overview');
  const canvas = await canvasImage();
  if (device === 'desktop') {
    await page.mouse.move(630,430);
    await page.mouse.down();
    await page.mouse.move(710,479,{steps:6});
    await page.mouse.up();
    await frames(page);
    assert.notEqual(await canvasImage(),canvas,'desktop drag alters canvas');
    const dragged = await canvasImage();
    await page.mouse.wheel(0,-190);
    await frames(page);
    assert.notEqual(await canvasImage(),dragged,'desktop wheel zoom alters canvas');
  } else {
    const touch = (type,touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const point = (x,y,id) => ({x,y,id});
    await touch('touchStart',[point(145,410,1)]);
    await touch('touchMove',[point(201,452,1)]);
    await touch('touchEnd',[]);
    await frames(page);
    assert.notEqual(await canvasImage(),canvas,'mobile drag alters canvas');
    const dragged = await canvasImage();
    await touch('touchStart',[point(140,410,2),point(240,410,3)]);
    await touch('touchMove',[point(95,410,2),point(285,410,3)]);
    await touch('touchEnd',[]);
    await frames(page);
    assert.notEqual(await canvasImage(),dragged,'mobile pinch alters canvas');
  }
  await page.locator('#reset').click();
  await frames(page);
  assert.match(await stats(page),/9,046 主词 · 21 支撑词/);
  const query = page.locator('#search');
  const found = await page.evaluate(queries => queries.map(word => {
    const input = document.querySelector('#search');
    const start = performance.now();
    input.value = word;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    return {word,ms:performance.now()-start,html:document.querySelector('#search-results').innerHTML};
  }),queries);
  await query.fill('');
  await open(page,'écrire',13871);
  await title(page).getByText('écrire',{exact:true}).waitFor();
  const textOfSenses = async () => {
    await page.locator('.sense-section').waitFor();
    return page.locator('.sense-list li').evaluateAll(nodes => nodes.map(el=>el.querySelector('p').textContent));
  };
  const writing = await textOfSenses();
  // The original center ripple remains active even with reduced motion.
  await page.waitForTimeout(1300);
  await frames(page);
  await shot('focus');
  const focused = (await page.screenshot({clip:device === 'mobile'
    ? {x:0,y:0,width:390,height:385} : {x:0,y:0,width:1020,height:960},scale:'css'})).toString('base64');
  await page.locator('.family-section [data-node="13873"]').click();
  await title(page).getByText('écriture',{exact:true}).waitFor();
  await page.locator('.sense-section').waitFor();
  await page.locator('#trail .trail-chip').filter({hasText:/^écrire$/}).click();
  await title(page).getByText('écrire',{exact:true}).waitFor();
  await page.locator('#panel-close').click();
  assert.equal(await page.locator('#panel').isVisible(),false);
  await page.locator('#focus-back').click();
  await page.locator('#family-start').click();
  await title(page).getByText('lent',{exact:true}).waitFor();
  await page.locator('#panel-content [data-family="lentement"]').click();
  await title(page).getByText('lentement',{exact:true}).waitFor();
  await page.locator('#focus-back').click();
  await page.locator('#add-open').click();
  await page.locator('#add-word').fill('zzmotpersonnel');
  await page.locator('#add-gloss').fill('测试个人词');
  await page.locator('#add-target').fill('jour');
  await page.locator('#add-relation').fill('我的关联');
  await page.locator('#add-form [type="submit"]').click();
  await title(page).getByText('zzmotpersonnel',{exact:true}).waitFor();
  assert.match(await page.locator('#panel-content').innerText(),/我的关系/);
  await page.reload();
  await query.fill('zzmot');
  await page.locator('#search-results [data-node]').first().click();
  await title(page).getByText('zzmotpersonnel',{exact:true}).waitFor();

  await open(page,'jour',7199);
  await page.locator('.sense-section').waitFor();
  const journey = await textOfSenses();
  if (variant === 'after') {
    await page.locator('.sense-more > summary').click();
    const usage = page.locator('.sense-usage');
    assert.equal(await usage.getAttribute('open'),null);
    await usage.locator('summary').click();
    await usage.getByText('Le jour se lève. · Le jour tombe.',{exact:true}).scrollIntoViewIfNeeded();
    assert.match(await usage.innerText(),/10879/);
    assert.match(await usage.innerText(),/34030/);
    assert.match(await usage.innerText(),/le jour se levait à peine/);
    await shot('usage');
  }
  report.checks.push(device+' '+variant+' gestures, reset, focus, family, trail, details, personal add/reload, whole search output');
  return {found,writing,journey,full,focused};
}
try {
  for (const [device,preset] of Object.entries(presets)) {
    const parity = {};
    for (const [variant,url] of Object.entries(origins)) {
      for (let trial=0;trial<(checkOnly?1:3);trial++) {
        const context = await browser.newContext({...preset,reducedMotion:'reduce'});
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror',error=>errors.push(error.message));
        const cdp = await context.newCDPSession(page);
        if (device === 'mobile' && !checkOnly) {
          await cdp.send('Network.enable');
          await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:1250000,uploadThroughput:625000});
          await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
        }
        await page.addInitScript(() => {
          function check() {
            const input = document.querySelector('#search');
            if (input) {
              input.value = 'écrire';
              input.dispatchEvent(new Event('input',{bubbles:true}));
              if (document.querySelector('#search-results [data-node]')) {
                window.firstSearchMs=performance.now();
                input.value='';
                input.dispatchEvent(new Event('input',{bubbles:true}));
                return;
              }
            }
            requestAnimationFrame(check);
          }
          requestAnimationFrame(check);
        });
        await page.goto(url,{waitUntil:'domcontentloaded'});
        await page.waitForFunction(()=>window.firstSearchMs);
        const cold = await page.evaluate(queries=>{
          const assets = [performance.getEntriesByType('navigation')[0],...performance.getEntriesByType('resource')]
            .filter(item=>item.decodedBodySize)
            .map(item=>({path:new URL(item.name).pathname,encoded:item.encodedBodySize,decoded:item.decodedBodySize,transfer:item.transferSize}));
          const input = document.querySelector('#search');
          const results = document.querySelector('#search-results');
          const search = queries.map(word=>{
            const t = performance.now();
            input.value=word;
            input.dispatchEvent(new Event('input',{bubbles:true}));
            return {word,ms:performance.now()-t};
          });
          input.value='';
          input.dispatchEvent(new Event('input',{bubbles:true}));
          return {firstSearch:window.firstSearchMs,assets,search,closed:results.classList.contains('hidden')};
        },queries);
        assert.equal(cold.closed,true);
        assert.equal(cold.assets.some(item=>item.path.includes('graph-senses/')),false);
        await page.evaluate(()=>{
          document.addEventListener('click',function onClick(event) {
            if (!event.target.closest('#search-results [data-node="9997"]')) return;
            document.removeEventListener('click',onClick,true);
            const start=performance.now();
            const observer = new MutationObserver(check);
            observer.observe(document.querySelector('#panel-content'),{childList:true,subtree:true});
            function check() {
              if (document.querySelector('.word-title')?.textContent !== 'prendre' || !document.querySelector('.sense-section')) return;
              observer.disconnect();
              window.detailMs=performance.now()-start;
            }
            queueMicrotask(check);
          },true);
        });
        await open(page,'prendre',9997);
        await page.waitForFunction(()=>typeof window.detailMs==='number');
        const detail = await page.evaluate(()=>({
          ms:window.detailMs,
          shards:performance.getEntriesByType('resource').filter(item=>item.name.includes('/graph-senses/'))
            .map(item=>({path:new URL(item.name).pathname,transfer:item.transferSize,encoded:item.encodedBodySize})),
        }));
        report.runs.push({device,variant,trial,cold,detail});
        if (trial === 0) {
          await page.reload();
          await page.waitForFunction(()=>window.firstSearchMs);
          parity[variant] = await verifyFlow(page,cdp,device,variant);
        }
        assert.deepEqual(errors,[]);
        await context.close();
      }
    }
    for (const word of ['écrire','ecrire','jour','porte']) {
      const oldRow = parity.before.found.find(x=>x.word===word);
      const newRow = parity.after.found.find(x=>x.word===word);
      assert.equal(oldRow.html.match(/data-node="(\d+)"/)?.[1],newRow.html.match(/data-node="(\d+)"/)?.[1]);
    }
    assert.deepEqual(parity.before.writing,parity.after.writing);
    assert.deepEqual(parity.before.journey,parity.after.journey);
    assert.equal(parity.before.full,parity.after.full,'full screen visual parity');
    const comparison = await browser.newPage();
    const changedPixels = await comparison.evaluate(async frames => {
      const images = await Promise.all(frames.map(data => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        return image.decode().then(()=>image);
      }));
      const [width,height] = [images[0].width,images[0].height];
      const canvas = document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const context=canvas.getContext('2d');
      const [a,b]=images.map(image=>{
        context.drawImage(image,0,0);
        return context.getImageData(0,0,width,height).data;
      });
      let count=0;
      for(let i=0;i<a.length;i+=4) if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]) count++;
      return count;
    },[parity.before.focused,parity.after.focused]);
    await comparison.close();
    assert(changedPixels <= 12, `unobscured settled canvas differs by ${changedPixels} pixels`);
    report.scenes[device] = {overviewPixelIdentical:true,focusCanvasChangedPixels:changedPixels};
  }

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(origins.after);
  let calls = 0;
  const shard = '**/graph-senses/31-*.json';
  await page.route(shard,route => {
    calls++;
    return calls===1 ? route.fulfill({status:503,body:'unavailable'}) : route.continue();
  });
  await open(page,'jour',7199);
  await page.getByRole('button',{name:'重试'}).click();
  await page.locator('.sense-section').waitFor();
  await open(page,'jour',7199);
  await page.locator('.sense-section').waitFor();
  assert.equal(calls,2);
  await context.close();
  report.checks.push('503 retry, repeat word memory-cache reuse');

  const race = await browser.newPage();
  await race.goto(origins.after);
  let release;
  const pending = new Promise(resolve=>{release=resolve;});
  let arrived;
  const intercepted = new Promise(resolve=>{arrived=resolve;});
  await race.route(shard,async route=>{arrived();await pending;await route.continue();});
  await open(race,'jour',7199);
  await intercepted;
  await open(race,'écrire',13871);
  await race.locator('.sense-section').waitFor();
  const finished = race.waitForResponse(response=>response.url().includes('/graph-senses/31-'));
  release();
  await finished;
  await frames(race);
  assert.match(await race.locator('.sense-section').innerText(),/Créer une représentation/);
  assert.equal(await title(race).innerText(),'écrire');
  report.checks.push('late shard cannot overwrite a newer node');

  const cachePage = await browser.newPage({reducedMotion:'no-preference'});
  await cachePage.goto(origins.after);
  await open(cachePage,'jour',7199);
  await cachePage.locator('.sense-section').waitFor();
  const stage = cachePage.locator('#stage');
  const during = await stage.evaluate(canvas=>canvas.toDataURL());
  await cachePage.waitForTimeout(1450);
  assert.notEqual(await stage.evaluate(canvas=>canvas.toDataURL()),during);
  await cachePage.reload();
  await open(cachePage,'jour',7199);
  await cachePage.locator('.sense-section').waitFor();
  const cached = await cachePage.evaluate(()=>performance.getEntriesByType('resource')
    .find(item=>item.name.includes('/graph-senses/31-')));
  assert.equal(cached?.transferSize,0);
  report.checks.push('original focus animation and immutable HTTP shard cache across reload');
} finally {
  await browser.close();
  writeFileSync(join(evidence,'measurements.json'),JSON.stringify(report,null,2));
}
