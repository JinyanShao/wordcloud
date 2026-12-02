import {createServer} from 'node:http';
import {readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';

const root = resolve(process.argv[2] || '.');
const port = Number(process.argv[3] || 8877);
const mime = {html:'text/html', css:'text/css', js:'text/javascript', mjs:'text/javascript', json:'application/json'};
const files = [
  'index.html',
  'app.js',
  'styles.css',
  'graph-data.js',
  'learner-content.js',
  'learner-sense-content.js',
  'learning/study.mjs',
  'learning/study-store.mjs',
  'learning/reader.mjs',
  'learning/vendor/ts-fsrs.mjs',
];
try {
  const shards = readdirSync(resolve(root,'graph-senses')).filter(name=>/^\d+-[0-9a-f]{16}\.json$/.test(name));
  files.push('graph-core.js', ...shards.map(name=>'graph-senses/'+name));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
try {
  const forms = readdirSync(resolve(root,'learning/forms')).filter(name=>/^\d+\.json$/.test(name));
  files.push('learning/contexts.json',...forms.map(name=>'learning/forms/'+name));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
try {
  const meta = readdirSync(resolve(root,'learning/meta')).filter(name=>/^\d+\.json$/.test(name));
  files.push(...meta.map(name=>'learning/meta/'+name));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const assets = new Map(files.map(name => {
  const raw = readFileSync(resolve(root,name));
  return [name, {raw, gzip:gzipSync(raw)}];
}));
createServer((request,response) => {
  const url = new URL(request.url,'http://localhost');
  const name = url.pathname.slice(1) || 'index.html';
  const asset = assets.get(name);
  if (!asset) return response.writeHead(404).end();
  const isGzip = /\bgzip\b/.test(request.headers['accept-encoding'] || '');
  const body = isGzip ? asset.gzip : asset.raw;
  response.writeHead(200,{
    'Content-Type':mime[name.split('.').at(-1)]+'; charset=utf-8',
    'Content-Length':body.length,
    'Cache-Control':name.startsWith('graph-senses/') ? 'public, max-age=31536000, immutable' : 'no-store',
    'Vary':'Accept-Encoding',
    ...(isGzip ? {'Content-Encoding':'gzip'} : {}),
  }).end(body);
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
