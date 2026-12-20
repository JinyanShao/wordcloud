// Run the app through its actual entry point. No external network calls, no account data.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)('playwright');
const port = process.env.WORDCLOUD_SMOKE_PORT || '8891';
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['scripts/preview.mjs', '.',port], {stdio:['ignore','pipe','inherit']});
let browser;
try {
 await new Promise((resolve,reject) => {
   server.stdout.once('data',resolve);
   server.once('error',reject);
   server.once('exit',(code) => reject(new Error(`preview exited ${code}`)));
 });
 browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
 const page = await browser.newPage({serviceWorkers:'block',viewport:{width:1360,height:950}});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
 await page.goto(base);
 await page.getByRole('button',{name:'savoir / connaître', exact:true}).click();
 const first = page.locator('[data-comparisons] article').first();
 await first.waitFor();
 const review = await first.innerText();
 assert.match(review,/connaître/);
 assert.match(review,/Je sais comment y aller/);
 assert.match(review,/Je connais bien Fribourg/);
 assert.match(review,/Je sais la réponse/);
 const search = page.locator('#search');
 await search.fill('critique');
 await page.waitForFunction(() => document.querySelector('#search-results')?.getAttribute('aria-busy') === 'false');
 const critiqueOptions = page.locator('#search-results button');
 assert((await critiqueOptions.count()) >= 2, 'Expected multiple POS entries for homograph critique');
 await critiqueOptions.filter({hasText: '名词'}).first().click();
 await page.locator('#panel .word-title').filter({hasText: 'critique'}).waitFor();
 assert.match(page.url(),/[?&]pos=NOM/);
 await page.locator('#study-open').click();
 await page.locator('#study-dialog').waitFor({state: 'visible'});
 await page.locator('#study-dialog [data-study-close]').click();
 await page.locator('#study-dialog').waitFor({state: 'hidden'});
 await page.goto(`${base}/?word=critique&pos=ADJ&lang=fr`);
 const french = page.locator('[data-comparisons] article').first();
 await french.waitFor();
 assert.match(await french.innerText(),/point critique/);
 assert.doesNotMatch(await french.innerText(),/\p{Script=Han}/u);
 assert.deepEqual(errors, []);
 console.log('PASS live comparison, context, ambiguity, homograph permalink, French-only and glossary regressions');
} finally {
 if (browser) await browser.close();
 server.kill();
}
