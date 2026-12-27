// The website: `site/` with live pieces of the app in it. `npm run site` builds it, with the app itself in `app/`.
import { cpSync, readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { define } from './vite.config.ts';
import { fill, PAGES } from './site/parts.ts';

const json = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

/** The verses that are on the page, as [surah, first verse, last verse]. The website needs only these, not the whole text. */
const SHOWN: [number, number, number][] = [[1, 1, 7], [21, 33, 33], [36, 40, 40], [108, 1, 3], [109, 1, 6], [110, 1, 3], [111, 1, 5], [112, 1, 4], [113, 1, 5], [114, 1, 6]];
const RECITER = 'data/timing/Husary_64kbps.bin';
/** The names of the letters, as the teacher says them. */
const NAMES = readdirSync(new URL('./public/voice', import.meta.url)).filter((f) => /^\d\d\.mp3$/.test(f));

function verses(): Plugin {
  const q = json('./public/data/quran.json'), kept = new Set<number>(), start: number[] = [];
  q.surahs.reduce((n: number, s: { ayahs: number }) => { start.push(n); return n + s.ayahs; }, 0);
  for (const [s, a, b] of SHOWN) for (let x = a; x <= b + 1; x++) kept.add(start[s - 1] + x - 1); // and the one after them, which decides how they end
  const only = (all: string[]) => all.map((t, i) => (kept.has(i) ? t : ''));
  const data = `export default ${JSON.stringify({ ...q, text: only(q.text), hyph: only(q.hyph), cuts: q.cuts.filter(([v]: number[]) => kept.has(v)) })}`;
  // When each word is recited: a list of numbers for each verse, in seven bits a byte, behind how many stretches there are.
  const all = readFileSync(new URL(`./public/${RECITER}`, import.meta.url)), times: number[] = [];
  for (let p = 0, v = 0; p < all.length; v++) {
    const from = p, next = () => { let n = 0, k = 1, c: number; do { c = all[p++]; n += (c & 127) * k; k *= 128; } while (c > 127); return n; };
    for (let n = next() * 4; n > 0; n--) next();
    if (kept.has(v)) times.push(...all.subarray(from, p)); else times.push(0);
  }
  return {
    name: 'verses',
    enforce: 'pre', // before Vite itself finds the real file
    resolveId: (id, from) => (id === 'virtual:quran' ? '\0quran' : /\/trace\.ts$/.test(id) && from && !from.includes('/site/') ? new URL('./site/no-trace.ts', import.meta.url).pathname : null),
    load: (id) => (id === '\0quran' ? data : null),
    configureServer(server) { server.middlewares.use((req, res, go) => { const name = NAMES.find((f) => req.url?.endsWith(`/voice/${f}`)); if (req.url?.endsWith(RECITER)) res.end(Buffer.from(times)); else if (name) res.end(readFileSync(new URL(`./public/voice/${name}`, import.meta.url))); else go(); }); },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: RECITER, source: Uint8Array.from(times) });
      for (const f of NAMES) this.emitFile({ type: 'asset', fileName: `voice/${f}`, source: readFileSync(new URL(`./public/voice/${f}`, import.meta.url)) });
      for (const f of ['icon.svg', 'icon-180.png', 'icon-512.png']) this.emitFile({ type: 'asset', fileName: f, source: readFileSync(new URL(`./public/${f}`, import.meta.url)) });
      this.emitFile({ type: 'asset', fileName: 'card.jpg', source: readFileSync(new URL('./site/card.jpg', import.meta.url)) });
    },
    closeBundle() { cpSync(new URL('./dist', import.meta.url), new URL('./dist-site/app', import.meta.url), { recursive: true }); },
  };
}

/** Fills in what the pages have in common, and what comes from the app's own data. */
const pages = (): Plugin => ({ name: 'pages', transformIndexHtml: (html, { filename }) => fill(html, /([\w-]+)\.html$/.exec(filename)![1]) });

export default defineConfig({
  root: 'site',
  base: './',
  define,
  publicDir: false,
  plugins: [react(), verses(), pages()],
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2022', outDir: '../dist-site', emptyOutDir: true, rolldownOptions: { input: PAGES.map((x) => new URL(`./site/${x}.html`, import.meta.url).pathname) } },
});
