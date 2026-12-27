// Collects the licences of everything that a build contains besides our own code: the packages of the page, and the crates of the
// native app on all its systems. node scripts/notices.ts writes public/licences.txt, which the page "About Rattil" shows.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = join(import.meta.dirname, '..');
interface Part { name: string; licence: string; text: string }
const parts: Part[] = [];

/** The licence file of a package. Of two to choose from, the shorter MIT text is enough. */
function textIn(dir: string): string {
  const files = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|unlicense|notice)/i.test(f) && !/\.(rs|spdx|html|yml|toml)$/i.test(f)).sort();
  const pick = files.find((f) => /mit/i.test(f)) ?? files.find((f) => /^(licen[cs]e|copying)(\.\w+)?$/i.test(f)) ?? files[0];
  try { return pick ? readFileSync(join(dir, pick), 'utf8') : ''; } catch { return ''; }
}

// The page: what `src` imports, and React's scheduler, which comes along.
const ORT = 'https://raw.githubusercontent.com/microsoft/onnxruntime';
for (const name of ['react', 'react-dom', 'scheduler', 'lucide-react', 'adhan', 'onnxruntime-web', '@tauri-apps/api', '@fontsource-variable/readex-pro', '@fontsource/scheherazade-new', '@fontsource/amiri-quran']) {
  const dir = join(root, 'node_modules', name), p = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version: string; license: string };
  const text = textIn(dir) || (name === 'onnxruntime-web' ? await (await fetch(`${ORT}/v${p.version}/LICENSE`)).text() : '');
  parts.push({ name: `${name} ${p.version}`, licence: p.license, text });
}

// What was made from the work of others and needs its notice: the models, and the list of English words.
const apache = readFileSync(join(root, 'scripts/licences/apache-2.0.txt'), 'utf8');
parts.push({ name: 'tajweed-v2 by Hisnlabs, weights rounded to 7 bits', licence: 'Apache-2.0', text: apache }, { name: 'sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01 by the k2-fsa project, its three parts joined into one', licence: 'Apache-2.0', text: apache },
  { name: 'The letter check by heart, taught with user_recited_verses_full by Greentech Apps, muaalem-annotated-v3 by Abdullah Aml (obadx) and the Quranic Audio Dataset by RetaSy', licence: 'CC-BY-4.0, MIT, CC-BY-4.0', text: 'The recitations themselves are not included. They were changed: what the listening model hears in them became the examples this model learned from.\nhttps://huggingface.co/datasets/greentechapps/user_recited_verses_full\nhttps://huggingface.co/datasets/obadx/muaalem-annotated-v3\nhttps://huggingface.co/datasets/RetaSy/quranic_audio_dataset\nhttps://creativecommons.org/licenses/by/4.0/' },
  { name: 'SCOWL, English word lists by Kevin Atkinson', licence: 'its own terms, free', text: readFileSync(join(root, 'scripts/licences/scowl.txt'), 'utf8') });

// The native app: every crate that ends up in it, on any system. What is only needed for building stays out.
interface Meta { packages: { id: string; name: string; version: string; license: string | null; authors: string[]; manifest_path: string }[]; resolve: { root: string; nodes: { id: string; deps: { pkg: string; dep_kinds: { kind: string | null }[] }[] }[] } }
const seen = new Set<string>();
for (const system of ['x86_64-unknown-linux-gnu', 'x86_64-pc-windows-msvc', 'aarch64-apple-darwin', 'x86_64-apple-darwin', 'aarch64-linux-android']) {
  const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--filter-platform', system, '--manifest-path', join(root, 'src-tauri/Cargo.toml')], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString()) as Meta;
  const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n])), all = new Map(meta.packages.map((p) => [p.id, p]));
  const walk = (id: string) => { for (const d of nodes.get(id)!.deps) if (!reached.has(d.pkg) && d.dep_kinds.some((k) => k.kind === null)) { reached.add(d.pkg); walk(d.pkg); } }, reached = new Set<string>();
  walk(meta.resolve.root);
  for (const id of reached) {
    const p = all.get(id)!, name = `${p.name} ${p.version}`;
    if (seen.has(name)) continue;
    seen.add(name);
    const dir = dirname(p.manifest_path), text = existsSync(dir) ? textIn(dir) : '';
    parts.push({ name, licence: p.license ?? 'see its source', text: text || `This package brings no licence text of its own. By ${p.authors.map((a) => a.replace(/ *<.*>/, '')).join(', ') || 'its authors'}, under ${p.license}.` });
  }
}

const same = new Map<string, Part[]>();
for (const p of parts) { const key = p.text.replace(/\s+/g, ' ').trim(); same.set(key, [...(same.get(key) ?? []), p]); }
const out = [...same.values()].map((ps) => `${'='.repeat(72)}\n${ps.map((p) => p.name).join(', ')}\n${[...new Set(ps.map((p) => p.licence))].join('; ')}\n${'-'.repeat(72)}\n${ps[0].text.trim()}\n`);
writeFileSync(join(root, 'public/licences.txt'), `Rattil contains these parts. Each keeps the licence of its authors.\n\n${out.join('\n')}`);
console.log(`${parts.length} parts, ${out.length} different texts, without a text: ${parts.filter((p) => p.text.startsWith('This package brings no')).length}`);
const kinds = new Map<string, number>(); for (const p of parts) kinds.set(p.licence, (kinds.get(p.licence) ?? 0) + 1);
console.log([...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n}`).join('\n'));
