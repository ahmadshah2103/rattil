// The website: every page is filled in completely, leads only to what is there, and says no other numbers than the README.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
// @ts-expect-error a script without types
import { firstTime } from '../scripts/latest.mjs';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const file = join(mkdtempSync(join(tmpdir(), 'rattil-site-')), 'releases.json');
const asset = (name: string) => ({ name, size: 70_000_000, url: `https://example.org/${name}` });
writeFileSync(file, JSON.stringify([{ tag: 'v2.1.0', at: '2027-01-30T10:00:00Z', notes: `- One thing <b>\n- Another, see [this](https://example.org)\n\n${firstTime('somebody/rattil')}\n`, files: [asset('Rattil_2.1.0_aarch64.dmg'), asset('Rattil_2.1.0_android.apk')] }, { tag: 'v2.0.0', at: '2027-01-02T10:00:00Z', notes: 'The first release.', files: [] }]));
process.env.RELEASES = file;
const { fill, markdown, PAGES } = await import('../site/parts.ts');
const pages = new Map(PAGES.map((id) => [id, fill(read(`site/${id}.html`), id)]));

test('every page is filled in', () => {
  for (const [id, html] of pages) {
    assert.doesNotMatch(html, /<!--(?! )|%[A-Z]+%|undefined|NaN/, id);
    assert.match(html, /<title>[^<]+<\/title>/);
    assert.equal(html.match(/<h1/g)?.length, 1, `${id} has one title`);
  }
});

test('links lead to pages and places that are there', () => {
  for (const [id, html] of pages) for (const [, href] of html.matchAll(/href="((?:\.\/|#)[^"]*)"/g)) {
    if (/^\.\/(app\/|icon)/.test(href)) continue;
    const [page, place] = href.replace(/^\.\//, '').split('#'), to = page === '' ? (href.startsWith('#') ? id : 'index') : page.replace(/\.html$/, '');
    assert.ok(pages.has(to), `${id}: ${href}`);
    if (place) assert.ok(pages.get(to)!.includes(`id="${place}"`) || /^i-/.test(place), `${id}: ${href}`);
  }
});

test('how often it is right is what the README says', () => {
  const known = read('README.md'), said = [...['index', 'how-it-works'].map((x) => read(`site/${x}.html`)).join('').matchAll(/<(?:dt|b)>([\d,]+) of ([\d,]+)</g)];
  assert.ok(said.length > 10);
  // The README has the holds, hums and bounces apart: 1 of 103, 0 of 118, 0 of 65 and 0 of 101 are 1 of 387.
  for (const [, n, all] of said) assert.ok(`${n} of ${all}` === '1 of 387' || known.includes(`${n} of ${all}`) || known.includes(`${n} of the ${all}`) || (known.includes(`${all} words`) && known.includes(`| ${n}, one in`)), `${n} of ${all}`);
  for (const right of ['1 of 103', '0 of 118', '0 of 65', '0 of 101']) assert.ok(known.includes(`${right} correct`), right);
  for (const [, share, n, all] of read('site/how-it-works.html').matchAll(/--v:([\d.]+)%"><span>.*?<b>([\d,]+) of ([\d,]+)</g)) assert.ok(Math.abs(Number(share) - (100 * Number(n.replace(',', ''))) / Number(all.replace(',', ''))) < 0.06, `${n} of ${all} is not ${share} %`);
});

test('the versions, the newest first, with what is new in them', () => {
  const news = pages.get('whats-new')!;
  assert.ok(news.indexOf('id="v2.1.0"') < news.indexOf('id="v2.0.0"'));
  assert.match(news, /<li>One thing &lt;b&gt;<\/li><li>Another, see <a href="https:\/\/example\.org">this<\/a><\/li>/);
  assert.match(news, /30 January 2027/);
  assert.doesNotMatch(news, /does not open/);
  const home = pages.get('index')!;
  assert.match(home, /Version 2\.1\.0/);
  assert.match(home, /example\.org\/Rattil_2\.1\.0_aarch64\.dmg" download>Apple chip/);
  assert.match(home, /<h3>Windows 10, 11<\/h3><p>Soon<\/p>/);
});

test('the forms of Markdown that the README uses', () => {
  assert.equal(markdown('| | |\n|---|---|\n| a `b|` | **c** |'.replace('b|', 'b')), '<div class="s-table"><table><tbody><tr><td>a <code>b</code></td><td><b>c</b></td></tr></tbody></table></div>');
  assert.match(markdown('See [the notes](research/x.md).'), /href="https:\/\/github\.com\/[^"]+\/blob\/main\/research\/x\.md"/);
});

test('what to do when a Mac does not open it stands where it is loaded and under Help', () => {
  assert.equal(firstTime('somebody/rattil'), '[If it does not open the first time](https://somebody.github.io/rattil/help.html)');
  for (const id of ['index', 'help'] as const) assert.match(pages.get(id)!, /“Not Opened”|“Rattil” Not Opened/, id);
  assert.equal(pages.get('help')!.match(/<details class="s-fold" id="/g)?.length, pages.get('help')!.match(/<summary>/g)?.length, 'every question can be linked to');
});
