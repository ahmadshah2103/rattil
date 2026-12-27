// Makes the icons of every system from the mark (src/ui/mark.ts), black on white: `node scripts/logo.ts`.
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MARK } from '../src/ui/mark.ts';

const root = new URL('..', import.meta.url).pathname, WHITE = '#ffffff', INK = '#000000', EDGE = '#e2e1dd';
/** The mark in the middle of a square of 64, `high` of it, its lines stronger by `bold`. */
const mark = (high: number, bold: number, ink = INK) => { const k = (64 * high) / 429; return `<path transform="translate(${(32 - 141.5 * k).toFixed(3)} ${(32 + 214.5 * k).toFixed(3)}) scale(${k.toFixed(5)})" d="${MARK}" fill="${ink}" stroke="${ink}" stroke-width="${bold}" stroke-linejoin="round"/>`; };
/** A white tile. Its fine edge keeps it a tile on a white ground. */
const tile = (r: number, high: number, bold: number) => `<rect x=".25" y=".25" width="63.5" height="63.5" rx="${r}" fill="${WHITE}" stroke="${EDGE}" stroke-width=".5"/>${mark(high, bold)}`;
const svg = (inner: string, field = '0 0 64 64', size = ' width="1024" height="1024"') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${field}"${size}>${inner}</svg>\n`;
const from = join(root, 'src-tauri/icons/source'), to = mkdtempSync(join(tmpdir(), 'rattil-icons-'));
const write = (path: string, text: string) => { writeFileSync(path, text); return path; };
/** Lets Tauri draw one file in the given sizes, or in all that a system needs. */
const draw = (file: string, ...more: string[]) => { const x = spawnSync('npx', ['tauri', 'icon', file, '-o', to, ...more], { cwd: root, encoding: 'utf8' }); if (x.status) throw Error(x.stderr || x.stdout); };

// In a tab the icon is tiny: larger, stronger, and without the edge.
write(join(root, 'public/icon.svg'), svg(`<rect width="64" height="64" rx="15" fill="${WHITE}"/>${mark(.8, 14)}`, undefined, ''));
write(join(from, 'icon.svg'), svg(tile(15, .7, 10)));
// Android shows only the inner two thirds of this, cut round on many phones.
write(join(from, 'mark.svg'), svg(mark(.45, 10)));
write(join(from, 'icons.json'), `{ "default": "icon.svg", "bg_color": "${WHITE}", "android_fg": "mark.svg", "android_fg_scale": 100, "android_monochrome": "mark.svg" }\n`);
// On a Mac the tile leaves room around itself.
write(join(from, 'mac.svg'), svg(`<g transform="translate(8 8)">${tile(14.5, .7, 10)}</g>`, '0 0 80 80'));

draw(join(from, 'mac.svg'));
copyFileSync(join(to, 'icon.icns'), join(root, 'src-tauri/icons/icon.icns'));
draw(join(from, 'icons.json'));
for (const f of readdirSync(join(root, 'src-tauri/icons'))) if (/\.(png|ico)$/.test(f)) copyFileSync(join(to, f), join(root, 'src-tauri/icons', f));
cpSync(join(to, 'android'), join(root, 'src-tauri/gen/android/app/src/main/res'), { recursive: true });
// The home screen of an iPhone and of an Android phone cut the corners themselves.
const whole = write(join(to, 'whole.svg'), svg(`<rect width="64" height="64" fill="${WHITE}"/>${mark(.66, 10)}`)), mask = write(join(to, 'mask.svg'), svg(`<rect width="64" height="64" fill="${WHITE}"/>${mark(.54, 10)}`));
for (const [file, sizes] of [[join(from, 'icon.svg'), [192, 512]], [whole, [180]]] as const) for (const n of sizes) { draw(file, '--png', String(n)); copyFileSync(join(to, `${n}x${n}.png`), join(root, `public/icon-${n}.png`)); }
draw(mask, '--png', '512');
copyFileSync(join(to, '512x512.png'), join(root, 'public/icon-mask.png'));
rmSync(to, { recursive: true });
