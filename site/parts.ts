// What the pages of the website have in common, and what is written into them when the website is built: numbers from the app's own
// data, parts of the README, the downloads and the notes of the versions. So none of it is typed twice.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { ROUNDS } from '../src/lib/arabic/course.ts';
import { htmlOf, LEGAL } from '../src/lib/legal.ts';
import { BOLD, FIELD, MARK } from '../src/ui/mark.ts';

const at = (path: string) => new URL(`../${path}`, import.meta.url), text = (path: string) => readFileSync(at(path), 'utf8'), json = (path: string) => JSON.parse(text(path));
export const REPO: string = json('package.json').repository.url.replace(/^git\+|\.git$/g, '');

// --- the same on every page
/** The pages in the menu, by the names of their files. */
export const MENU = [['how-it-works', 'How it works'], ['contribute', 'Contribute'], ['whats-new', 'What’s new'], ['help', 'Help']] as const;
export const PAGES = ['index', ...MENU.map(([id]) => id), 'privacy', 'terms'];
const mark = `<svg viewBox="${FIELD}" aria-hidden="true"><path d="${MARK}" fill="currentColor" stroke="currentColor" stroke-width="${BOLD}" stroke-linejoin="round"/></svg>`;
const icon = (id: string, d: string) => `<symbol id="i-${id}" viewBox="0 0 24 24">${d}</symbol>`;
const head = (title: string, say: string) => `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${say}">
<meta name="theme-color" content="#f8f8f6">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${say}">
<meta property="og:type" content="website">
<meta property="og:image" content="%SITE%card.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="./icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="./icon-180.png">
<script>document.documentElement.classList.add('js');{const m=matchMedia('(prefers-color-scheme: dark)'),f=()=>{document.documentElement.dataset.theme=m.matches?'dark':'light'};f();m.addEventListener('change',f)}</script>`;
const top = (page: string) => `<svg style="display: none"><defs>${icon('mic', '<path d="M12 19v3M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>')}${icon('out', '<path d="M7 7h10v10M7 17 17 7"/>')}${icon('down', '<path d="m6 9 6 6 6-6"/>')}${icon('go', '<path d="M5 12h14m-6-6 6 6-6 6"/>')}</defs></svg>
<a class="skip" href="#main">Skip to the content</a>
<header class="top">
  <a class="brand" href="./"${page === 'index' ? ' aria-current="page"' : ''}>${mark}Rattil</a>
  <nav aria-label="Pages">${MENU.map(([id, name]) => `<a href="./${id}.html"${id === page ? ' aria-current="page"' : ''}>${name}</a>`).join('')}</nav>
  <a class="btn main" href="${page === 'index' ? '' : './'}#get">Get Rattil</a>
</header>`;
const foot = `<footer class="imprint">
  <p>Made by Ahmad Shah. Free software, <a href="%REPO%/blob/main/LICENSE">GPL 3</a>.<br>Quran text by <a href="https://tanzil.net">Tanzil</a>, recitations by <a href="https://everyayah.com">EveryAyah</a>. <a href="./how-it-works.html#sources">All sources</a></p>
  <nav aria-label="More"><a href="%REPO%">GitHub</a><a href="%REPO%/issues">Report a problem</a><a href="./privacy.html">Privacy policy</a><a href="./terms.html">Terms of use</a></nav>
</footer>`;

// --- numbers
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], say = (n: number) => WORDS[n] ?? `${n}`, big = (t: string) => t[0].toUpperCase() + t.slice(1);
const mb = (n: number) => `${Math.round(n / 1e6)} MB`, size = (...files: string[]) => mb(files.reduce((n, f) => n + statSync(at(`public/model/${f}`)).size, 0));
export function numbers(): Record<string, string> {
  const arabic: { alone: number; lem: string[] } = json('public/data/arabic.json'), shelf = json('public/books/index.json');
  let all = 0, known = 0; // every word of the Quran, and those whose word in the dictionary the passages teach
  for (const v of arabic.lem) for (const w of v.split(' ')) { all++; if (w && w.split('+').every((k) => parseInt(k, 36) < arabic.alone)) known++; }
  return {
    WORDS: `${arabic.alone}`, STEPS: `${ROUNDS.reduce((n, r) => n + r.steps.length, 0)}`, SHARE: `${Math.round((10 * known) / all)}`,
    HADITH: big(say(shelf.hadith.length)), TAFSIR: say(shelf.tafsir.length),
    EAR: size('tajweed-v2-int7.onnx'), LETTERS: size('decide-int7.onnx'), ENGLISH: size('english.onnx', 'english.bin'), MODELS: size('tajweed-v2-int7.onnx', 'decide-int7.onnx'),
  };
}

// --- from the README and from the notes of a version
const safe = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A link of the README, seen from the website. */
const to = (href: string) => (/^https?:|^mailto:/.test(href) ? href : href.startsWith('#') ? `${REPO}${href}` : `${REPO}/blob/main/${href}`);
export const inline = (t: string): string => t.split(/(`[^`]+`|\[(?:[^\]`]|`[^`]*`)+\]\([^)\s]+\)|<https?:[^>]+>|\*\*.+?\*\*)/).map((x) => {
  const a = /^\[(.+)\]\(([^)\s]+)\)$/s.exec(x), u = /^<(https?:.+)>$/.exec(x), b = /^\*\*(.+)\*\*$/s.exec(x), c = /^`(.+)`$/.exec(x);
  return c ? `<code>${safe(c[1])}</code>` : a ? `<a href="${safe(to(a[2]))}">${inline(a[1])}</a>` : u ? `<a href="${safe(u[1])}">${safe(u[1])}</a>` : b ? `<b>${inline(b[1])}</b>` : safe(x);
}).join('');
/** The few forms of Markdown that these texts have: paragraphs, lists, tables, headings. */
export function markdown(t: string): string {
  return t.trim().split(/\n{2,}/).map((block) => {
    const lines = block.split('\n'), cells = (l: string) => l.replace(/^\||\|\s*$/g, '').split('|').map((x) => x.trim());
    if (lines[0].startsWith('|')) {
      const names = cells(lines[0]), rows = lines.slice(2).map(cells);
      return `<div class="s-table"><table>${names.some(Boolean) ? `<thead><tr>${names.map((x) => `<th>${inline(x)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${names[i] ? ` data-is="${safe(names[i])}"` : ''}>${inline(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    if (/^[-*] /.test(lines[0])) return `<ul>${block.split(/\n(?=[-*] )/).map((x) => `<li>${inline(x.slice(2))}</li>`).join('')}</ul>`;
    const h = /^(#{2,4}) (.+)$/.exec(block);
    return h ? `<h4>${inline(h[2])}</h4>` : `<p>${inline(block)}</p>`;
  }).join('\n');
}
export function readme(heading: string): string {
  const all = text('README.md').split(/^## /m), part = all.find((x) => x.startsWith(`${heading}\n`));
  if (!part) throw Error(`The README has no part “${heading}”.`);
  return markdown(part.slice(heading.length));
}

// --- the versions
interface Release { tag: string; at: string; notes: string; files: { name: string; size: number; url: string }[] }
/** All versions, the newest first. `site/releases.json` is made when the website is built on GitHub. `RELEASES` names another file, for a try. */
function releases(): Release[] { const from = process.env.RELEASES ?? at('site/releases.json'); return existsSync(from) ? JSON.parse(readFileSync(from, 'utf8')) : []; }
const numberOf = (r: Release) => r.tag.replace(/^v/, ''), day = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
const FILES: Record<string, [RegExp, string][]> = {
  linux: [[/\.AppImage$/, 'AppImage'], [/\.deb$/, 'Debian, Ubuntu'], [/\.rpm$/, 'Fedora']],
  windows: [[/-setup\.exe$/, 'Installer'], [/\.msi$/, 'MSI']],
  mac: [[/(aarch64|arm64).*\.dmg$/, 'Apple chip'], [/(x64|x86_64).*\.dmg$/, 'Intel']],
  android: [[/android\.apk$/, 'App'], [/old-phones\.apk$/, 'For old phones']],
};
const files = (r: Release | undefined, system: string, hint: string) => {
  const links = FILES[system].map(([test, label]) => { const f = r?.files.find((x) => test.test(x.name)); return f ? `<a class="btn" href="${f.url}" download>${label}<span class="size">${mb(f.size)}</span></a>` : ''; }).join('');
  return links ? `<p>${hint}</p><div>${links}</div>` : '<p>Soon</p>';
};
const news = (all: Release[]) => (all.length ? all.map((r) => `<article id="${r.tag}"><h2>${numberOf(r)}</h2><time datetime="${r.at}">${day(r.at)}</time><div class="prose">${markdown(r.notes.replace(/\n*\[If it does not open[^\n]*\n*$/, '') || 'Small repairs.')}</div></article>`).join('\n')
  : `<p><a href="${REPO}/releases">All versions are on GitHub</a></p>`);

/** What a Mac asks the first time, with a picture of what to press. The pictures only show what the words say. */
const mac = `<ol class="s-mac">
  <li><div class="s-win" aria-hidden="true"><b>“Rattil” Not Opened</b><span>Move to Trash</span><span class="on">Done</span></div><p>Press “Done”.</p></li>
  <li><div class="s-win wide" aria-hidden="true"><b>Security</b><p>“Rattil” was blocked to protect your Mac.</p><span class="on">Open Anyway</span></div><p>Open System Settings, “Privacy &amp; Security”. Scroll down to “Security”, and press “Open Anyway”.</p><a class="btn s-open" href="x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Security">Open these settings</a></li>
  <li><div class="s-win" aria-hidden="true"><b>Open “Rattil”?</b><span class="on">Open Anyway</span></div><p>Press “Open Anyway” or “Open”, and enter the password of your Mac. It does not ask again.</p></li>
</ol>
<p class="s-gone">No “Open Anyway” there? It goes away after about an hour. Open Rattil again, and it is back.</p>`;

/** Sound, as it looks: the same picture every time. */
const wave = () => { const n = 34, h = (i: number) => 6 + 58 * Math.abs(Math.sin(i * 0.55) * Math.sin(i * 1.7 + 0.6)) * Math.sin((Math.PI * (i + 1)) / (n + 1)) ** 0.7; return `<svg viewBox="0 0 ${n * 6 - 3} 70" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<rect x="${i * 6}" y="${(35 - h(i) / 2).toFixed(1)}" width="3" height="${h(i).toFixed(1)}" rx="1.5"/>`).join('')}</svg>`; };

/** Fills in a page. Its file has only what is its own. */
export function fill(html: string, page: string): string {
  const n = numbers(), all = releases();
  return html
    .replace(/<!--head:(.+?)\|(.+?)-->/, (_, a: string, b: string) => head(a, b)).replace('<!--top-->', () => top(page)).replace('<!--foot-->', () => foot)
    .replace(/<!--legal:(\w+)-->/, (_, id: string) => htmlOf(LEGAL.find((x) => x.id === id)!))
    .replace(/<!--readme:(.+?)-->/g, (_, h: string) => readme(h)).replace('<!--wave-->', wave).replace('<!--mac-->', mac).replace('<!--news-->', () => news(all))
    .replace(/<!--files:(\w+) (.*?)-->/g, (_, system: string, hint: string) => files(all[0], system, hint)).replace('<!--release-->', all[0] ? `Version ${numberOf(all[0])}` : '')
    .replaceAll('%REPO%', REPO).replaceAll('%SITE%', (process.env.SITE_URL ?? '').replace(/\/?$/, '/'))
    .replace(/%([A-Z]+)%/g, (x, k: string) => n[k] ?? x);
}
