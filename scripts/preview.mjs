import {createServer} from 'node:http';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';

const root = resolve(process.argv[2] || process.env.WORDCLOUD_DIR || '.');
const port = Number(process.argv[3] || process.env.WORDCLOUD_PORT || 8877);
const host = process.env.WORDCLOUD_HOST || '127.0.0.1';
const mime = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  md: 'text/markdown',
  txt: 'text/plain',
};
const files = [
  'index.html',
  'lang-init.js',
  'app.js',
  'styles.css',
  'learner-content.js',
  'learner-sense-content.js',
  'sw.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'NOTICE.md',
  'LICENSE',
  'learning/study.mjs',
  'learning/study-store.mjs',
  'learning/trace-store.mjs',
  'learning/gist-sync.mjs',
  'learning/root-galaxies.mjs',
  'learning/reader.mjs',
  'learning/lexical-policy.mjs',
  'learning/patterns.mjs',
  'learning/i18n.mjs',
  'learning/speech.mjs',
  'learning/core-relations.json',
  'learning/gloss-overrides.json',
  'learning/decks/prototype-decks.json',
  'learning/decks/curated-prototype.json',
  'learning/SOURCES.md',
  'learning/vendor/ts-fsrs.mjs',
  'learning/vendor/ts-fsrs.LICENSE.txt',
].filter((name) => existsSync(resolve(root, name)));
try {
  const shards = readdirSync(resolve(root, 'graph-senses')).filter((name) => /^\d+-[0-9a-f]{16}\.json$/.test(name));
  files.push('graph-core.js', 'graph-core.json', ...shards.map((name) => 'graph-senses/' + name));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
try {
  const forms = readdirSync(resolve(root, 'learning/forms')).filter((name) => /^\d+\.json$/.test(name));
  files.push('learning/contexts.json', ...forms.map((name) => 'learning/forms/' + name));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
try {
  const meta = readdirSync(resolve(root, 'learning/meta')).filter((name) => /^\d+\.json$/.test(name));
  files.push(...meta.map((name) => 'learning/meta/' + name));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const assets = new Map(files.map((name) => {
  const raw = readFileSync(resolve(root, name));
  return [name, {raw, gzip: gzipSync(raw)}];
}));
const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const name = url.pathname.slice(1) || 'index.html';
  const asset = assets.get(name);
  if (!asset) return response.writeHead(404).end();
  const ext = name.includes('.') ? name.split('.').at(-1) : 'txt';
  const type = mime[ext] || 'text/plain';
  const isGzip = /\bgzip\b/.test(request.headers['accept-encoding'] || '');
  const body = isGzip ? asset.gzip : asset.raw;
  response.writeHead(200, {
    'Content-Type': `${type}; charset=utf-8`,
    'Content-Length': body.length,
    'Cache-Control': name.startsWith('graph-senses/') ? 'public, max-age=31536000, immutable' : 'no-store',
    'Vary': 'Accept-Encoding',
    ...(isGzip ? {'Content-Encoding': 'gzip'} : {}),
  }).end(body);
}).listen(port, host, () => console.log(`http://${host}:${port}/`));

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => server.close(() => process.exit(0)));
}
