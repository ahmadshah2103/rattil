import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { state } from './scripts/state.mjs';

// These two headers let the browser give the model several CPU threads.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

/** Tells the service worker which files make up this build, and gives the build a fingerprint. Books are kept when they are opened. */
function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'offline',
    apply: 'build',
    configResolved: (c) => { out = c.build.outDir; },
    closeBundle() {
      const all = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? all(p) : [p]; });
      const files = all(out).filter((f) => !/sw\.js$|\.map$/.test(f)).sort(), hash = createHash('sha256');
      const list = files.map((f) => { const own = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 10), name = relative(out, f).split(sep).join('/'); hash.update(name).update(own); return [name === 'index.html' ? './' : name, own]; });
      const sw = join(out, 'sw.js');
      writeFileSync(sw, readFileSync(sw, 'utf8').replace('__BUILD__', hash.digest('hex').slice(0, 12)).replace('/*__FILES__*/', list.filter(([f]) => !f.endsWith('.pack')).map(([f, own]) => `${JSON.stringify(f)}: '${own}'`).join(', ')));
    },
  };
}

/** What the page may load, and from where. The rules are those of the app of its own (src-tauri/tauri.conf.json), which brings them itself. */
function policy(): Plugin {
  return {
    name: 'policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (process.env.TAURI_ENV_PLATFORM) return html;
        const rules: Record<string, string> = { ...JSON.parse(readFileSync(new URL('src-tauri/tauri.conf.json', import.meta.url), 'utf8')).app.security.csp, 'object-src': "'none'", 'base-uri': "'none'", 'form-action': "'none'" };
        // Only the installed app asks for newer versions. In a browser, the page is always the newest one.
        rules['connect-src'] = rules['connect-src'].replace(' https://api.github.com', '');
        for (const [, script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) rules['script-src'] += ` 'sha256-${createHash('sha256').update(script).digest('base64')}'`;
        return html.replace('<meta charset="utf-8">', `$&\n<meta http-equiv="Content-Security-Policy" content="${Object.entries(rules).map(([k, v]) => `${k} ${v}`).join('; ')}">`);
      },
    },
  };
}

/** How many megabytes have to come over the line before everything works without the internet. Books are not among them. */
const size = () => { const all = (dir: string): number => readdirSync(dir).reduce((n, f) => { const p = join(dir, f), s = statSync(p); return n + (s.isDirectory() ? (f === 'books' ? 0 : all(p)) : s.size); }, 0); return Math.round(all('public') / 1e6) + 2; };

const { build, day } = state();
/** What is put into the code while it is built (src/build.d.ts). */
export const define = { __APP_SIZE__: size(), __BUILD__: JSON.stringify(build), __BUILT__: JSON.stringify(day) };

export default defineConfig({
  base: './',
  define,
  plugins: [react(), offline(), policy()],
  // The runtime comes from public/ort; without this the build would pack its 15 MB a second time.
  resolve: { conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions] },
  server: { headers },
  preview: { headers },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
