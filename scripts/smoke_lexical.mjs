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
 await page.getByRole('button',{name:'阅读', exact:true}).click();
 const dialog = page.getByRole('dialog');
 const fill = async text => {
  await dialog.getByRole('textbox').fill(text);
  await dialog.getByRole('button',{name:'解析文本',exact:true}).click();
 };
 await fill('Déterminer les points critiques de la fonction. Je lis une critique de film. Le mot critique reste ambigu.');
 await dialog.getByRole('button',{name:'critiques',exact:true}).click();
 let card = dialog.locator('[data-context-usage]');
 assert.match(await card.innerText(),/临界点/);
 await dialog.getByRole('button',{name:'critique',exact:true}).first().click();
 assert.match(await card.innerText(),/评论文章/);
 await dialog.getByRole('button',{name:'在词网中打开',exact:true}).click();
 await page.locator('#panel [data-context-usage]').waitFor();
 assert.match(page.url(),/[?&]pos=NOM/);
 assert.match(await page.locator('#panel [data-context-usage]').innerText(),/评论文章/);
 await page.getByRole('button',{name:'阅读',exact:true}).click();
 await fill('critique');
 await dialog.getByRole('button',{name:'critique',exact:true}).click();
 assert.match(await dialog.innerText(),/有几个可能的词条/);
 assert.equal(await dialog.locator('[data-context-usage]').count(),0);
 await fill('Je peux accéder au dossier. J’ai obtenu l’autorisation.');
 await dialog.getByRole('button',{name:'accéder',exact:true}).click();
 assert.match(await dialog.locator('[data-context-usage]').innerText(),/访问/);
 await dialog.getByRole('button',{name:'obtenu',exact:true}).click();
 assert.match(await dialog.locator('[data-context-usage]').innerText(),/获得/);
 await dialog.getByRole('button',{name:'关闭阅读辅助',exact:true}).click();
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
