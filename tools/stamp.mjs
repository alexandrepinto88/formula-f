// Run before every push:  node tools/stamp.mjs        (node tools/stamp.mjs --check  only says whether it is needed)
// GitHub Pages lets browsers keep files for ten minutes, so right after a publish a player could get new files mixed with
// old ones. This writes a version into index.html: the import map then sends every module of src/ to its own ?v=<version>
// address, which no browser has kept yet, and the home screen shows the version, so it is easy to tell which one is open.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

process.chdir(path.join(import.meta.dirname, '..'));
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith('.js') ? [`${d}/${e.name}`] : []).sort();
const files = walk('src'), html = fs.readFileSync('index.html', 'utf8'), hash = createHash('sha1');
for (const f of files) hash.update(f + '\n' + fs.readFileSync(f));
// the page itself counts too (all the styles are in it), without the parts written below
hash.update(html.replace(/<script type="importmap">.*?<\/script>/s, '').replace(/<meta name="build"[^>]*>/, '').replace(/src="src\/main\.js[^"]*"/, '').replace(/id="ver">[^<]*</, ''));
const id = hash.digest('hex').slice(0, 8), old = /<meta name="build" content="([^"]*)">/.exec(html)?.[1];
if (old === id) { console.log('up to date:', id, /id="ver">([^<]*)</.exec(html)?.[1]); process.exit(0); }
if (process.argv.includes('--check')) { console.log(`index.html has ${old}, the code is ${id}: run node tools/stamp.mjs`); process.exit(1); }
const p = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()).map(x => [x.type, x.value]));
const map = { imports: { three: './vendor/three/three.module.min.js', 'three/addons/': './vendor/three/addons/', ...Object.fromEntries(files.map(f => [`./${f}`, `./${f}?v=${id}`])) } };
const put = (s, re, to) => { if (!re.test(s)) throw new Error('not found in index.html: ' + re); return s.replace(re, () => to); };
let out = put(html, /<script type="importmap">.*?<\/script>/s, `<script type="importmap">${JSON.stringify(map)}</script>`);
out = put(out, /<meta name="build" content="[^"]*">/, `<meta name="build" content="${id}">`);
out = put(out, /src="src\/main\.js[^"]*"/, `src="src/main.js?v=${id}"`);
out = put(out, /id="ver">[^<]*</, `id="ver">versão ${p.day}/${p.month} ${p.hour}:${p.minute}<`);
fs.writeFileSync('index.html', out); console.log('stamped', id, `${files.length} modules`);
