// The way through the app: links, tabs, sheets, and the way back. A small history stands in for the one of the browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const listeners: Record<string, ((e: unknown) => void)[]> = {}, store = new Map<string, string>();
let stack: { state: unknown; url: string }[] = [{ state: null, url: '#/' }], here = 0, narrow = true;
/** Timers of the same length run in turn, so after so many of them a chain of steps has come to its end, however slow the machine is. */
const wait = async (steps = 6) => { for (let k = 0; k < steps; k++) await new Promise((ok) => setTimeout(ok, 1)); };
const g = globalThis as Record<string, unknown>;
g.location = { get hash() { return stack[here].url === '#/' ? '' : stack[here].url; } };
g.history = {
  scrollRestoration: 'auto',
  get state() { return stack[here].state; },
  pushState(state: unknown, _: string, url?: string) { stack = [...stack.slice(0, here + 1), { state, url: url ?? stack[here].url }]; here++; },
  replaceState(state: unknown, _: string, url?: string) { stack[here] = { state, url: url ?? stack[here].url }; },
  go(d: number) { setTimeout(() => { if (here + d < 0 || here + d >= stack.length) return; here += d; listeners.popstate.forEach((f) => f({ state: stack[here].state })); }, 1); },
};
g.sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
g.matchMedia = () => ({ get matches() { return narrow; } });
g.window = { addEventListener: (k: string, f: (e: unknown) => void) => { (listeners[k] ??= []).push(f); }, setTimeout };
g.document = { addEventListener: () => {} };
const { go, back, openTab, cover, note, startNav, screenOf, tabOf } = await import('../src/lib/nav.ts');
startNav();
const url = () => stack[here].url, id = () => (stack[here].state as { id: number }).id, phoneBack = async () => { (g.history as History).go(-1); await wait(); };
const restart = async () => { while (here > 0) await phoneBack(); go('#/', 'step'); await wait(); };

test('a link leads on, and both ways back lead to the page before', async () => {
  go('#/learn'); go('#/learn/ikhfa');
  assert.equal(url(), '#/learn/ikhfa');
  back('#/learn'); await wait();
  assert.equal(url(), '#/learn');
  await phoneBack();
  assert.equal(url(), '#/');
  assert.equal(here, 0);
});
test('the next verse takes no entry', async () => {
  await restart();
  go('#/recite/1/1'); go('#/recite/1/2', 'step'); go('#/recite/1/3');
  assert.deepEqual([url(), here], ['#/recite/1/3', 1]);
  back('#/'); await wait();
  assert.equal(url(), '#/');
});
test('tabs keep where they were left, and do not pile up', async () => {
  await restart();
  openTab('mushaf'); go('#/mushaf/page/12', 'step');
  openTab('progress'); openTab('learn');
  assert.equal(here, 1);
  go('#/learn/ikhfa'); openTab('mushaf');
  assert.equal(url(), '#/mushaf/page/12');
  openTab('learn'); await wait();
  assert.equal(url(), '#/learn/ikhfa');
  openTab('learn'); await wait();
  assert.equal(url(), '#/learn');
  await phoneBack();
  assert.equal(url(), '#/');
});
test('the arrow of a page that a tab opened leads to its parent, not to another tab', async () => {
  await restart();
  openTab('learn'); go('#/learn/ikhfa'); openTab('progress'); openTab('mushaf');
  assert.equal(here, 3);
  openTab('learn'); await wait();
  assert.equal(here, 2, 'the lesson is the page before, so there is a way back to it');
  back('#/learn'); await wait();
  assert.equal(url(), '#/learn');
});
test('a page that was opened from another tab is gone when it was closed, and the tab is as it was', async () => {
  await restart();
  openTab('mushaf'); note('#/mushaf/page/12'); openTab('learn'); openTab('today'); await wait();
  go('#/khatmah/7/3'); await phoneBack();
  openTab('mushaf'); await wait();
  assert.equal(url(), '#/mushaf/page/12');
  openTab('today'); await wait();
  go('#/learn/ikhfa'); back('#/learn'); await wait();
  assert.equal(url(), '#/');
  openTab('learn'); await wait();
  assert.equal(url(), '#/learn');
  // Who did not close it finds it there.
  openTab('today'); await wait();
  go('#/learn/ikhfa'); openTab('today'); await wait(); openTab('learn'); await wait();
  assert.equal(url(), '#/learn/ikhfa');
});
test('hiding the words is a switch in the mushaf: it is the same screen, takes no entry, and is kept as it was left', async () => {
  await restart();
  openTab('mushaf'); note('#/mushaf/page/12');
  const was = id(), n = here;
  note('#/mushaf/2/77/hidden'); openTab('progress'); openTab('mushaf'); await wait();
  assert.deepEqual([url(), id(), here], ['#/mushaf/2/77/hidden', was, n]);
  note('#/mushaf/page/12');
  assert.deepEqual([url(), here, screenOf('#/mushaf/2/77/hidden')], ['#/mushaf/page/12', n, 'mushaf']);
});
test('a screen can tell whether a link led to it, or the way back', async () => {
  await restart();
  go('#/mushaf/112/1/hidden');
  const first = id();
  note('#/mushaf/113/1/hidden'); go('#/learn/ikhfa'); await phoneBack();
  assert.deepEqual([url(), id()], ['#/mushaf/113/1/hidden', first]);
  await phoneBack(); go('#/mushaf/113/1/hidden');
  assert.notEqual(id(), first, 'the same address from a link is a new beginning');
  await restart();
  openTab('mushaf'); go('#/mushaf/2/255');
  const place = id();
  go('#/mushaf/18/1');
  assert.notEqual(id(), place);
  await phoneBack();
  assert.equal(id(), place);
});
test('a place chosen from the list of surahs can be undone, and the list is not in the way', async () => {
  await restart();
  openTab('mushaf'); go('#/mushaf/page/12', 'step'); go('#/mushaf/index');
  assert.equal(screenOf(url()), 'index');
  go('#/mushaf/67/1'); await wait();
  assert.deepEqual([url(), here], ['#/mushaf/67/1', 2]);
  await phoneBack();
  assert.deepEqual([url(), here], ['#/mushaf/page/12', 1]);
});
test('pages that are turned take no entry, and are found again', async () => {
  await restart();
  openTab('mushaf'); note('#/mushaf/page/12'); note('#/mushaf/page/13');
  assert.deepEqual([url(), here], ['#/mushaf/page/13', 1]);
  openTab('learn'); openTab('mushaf'); await wait();
  assert.equal(url(), '#/mushaf/page/13');
  note('#/learn'); // a page that is no longer open has nothing to say
  assert.equal(url(), '#/mushaf/page/13');
});
test('a page that was just turned is not forgotten by who goes elsewhere at once', async () => {
  await restart();
  openTab('mushaf'); note('#/mushaf/page/12'); note('#/mushaf/page/13', 300);
  openTab('learn'); openTab('mushaf'); await wait();
  assert.equal(url(), '#/mushaf/page/13');
  note('#/mushaf/page/14', 300); go('#/mushaf/18/1'); note('#/mushaf/page/295', 300);
  await phoneBack();
  assert.equal(url(), '#/mushaf/page/14');
  note('#/mushaf/page/15', 300);
  let bare = true;
  cover(() => { bare = false; });
  note('#/mushaf/page/16', 300);
  await phoneBack();
  assert.deepEqual([bare, url()], [false, '#/mushaf/page/16']);
});
test('without the bars, pages are turned too: “Back” brings the bars back, on the page that is open', async () => {
  await restart();
  openTab('mushaf'); note('#/mushaf/page/12');
  let bare = true;
  const off = cover(() => { bare = false; });
  note('#/mushaf/page/15');
  assert.deepEqual([url(), here], ['#/mushaf/page/15', 2]);
  await phoneBack();
  assert.deepEqual([bare, url(), here], [false, '#/mushaf/page/15', 1]);
  off(); await wait();
  assert.equal(here, 1);
});
test('a sheet over a page without bars: “Back” closes one after the other', async () => {
  await restart();
  openTab('mushaf');
  const closed: string[] = [], offBare = cover(() => { closed.push('bare'); }), offSheet = cover(() => { closed.push('sheet'); });
  assert.equal(here, 3);
  await phoneBack(); offSheet(); await wait();
  assert.deepEqual([closed, here], [['sheet'], 2]);
  const again = cover(() => { closed.push('again'); });
  assert.equal(here, 3);
  again(); await wait(); // closed by hand
  assert.deepEqual([closed, here], [['sheet'], 2]);
  await phoneBack(); offBare(); await wait();
  assert.deepEqual([closed, here], [['sheet', 'bare'], 1]);
});
test('a link in such a sheet leads on, and back to the page', async () => {
  await restart();
  openTab('mushaf'); note('#/mushaf/page/12');
  const offs: (() => void)[] = [];
  offs.push(cover(() => offs[0]())); note('#/mushaf/page/14'); offs.push(cover(() => offs[1]()));
  go('#/recite/2/3'); await wait(12);
  assert.deepEqual([url(), here], ['#/recite/2/3', 2]);
  await phoneBack();
  assert.deepEqual([url(), here], ['#/mushaf/page/14', 1]);
});
test('places in the mushaf can be undone', async () => {
  await restart();
  openTab('mushaf'); go('#/mushaf/2/255'); go('#/mushaf/18/1');
  assert.equal(here, 3);
  await phoneBack();
  assert.equal(url(), '#/mushaf/2/255');
});
test('“Back” closes a sheet, and the page stays', async () => {
  await restart();
  go('#/learn');
  let open = true;
  const off = cover(() => { open = false; });
  assert.equal(here, 2);
  await phoneBack();
  assert.deepEqual([open, url(), here], [false, '#/learn', 1]);
  off(); await wait();
  assert.equal(here, 1, 'and nothing more happens when it is taken away');
});
test('a sheet that is closed by hand leaves nothing behind', async () => {
  await restart();
  go('#/learn');
  const off = cover(() => {});
  off(); await wait();
  assert.deepEqual([url(), here], ['#/learn', 1]);
});
test('one sheet after another shares the entry', async () => {
  await restart();
  const off = cover(() => {});
  off(); const off2 = cover(() => {}); await wait();
  assert.equal(here, 1);
  off2(); await wait();
  assert.equal(here, 0);
});
test('a link in a sheet closes it and leads on', async () => {
  await restart();
  go('#/learn');
  let open = true;
  const off = cover(() => { open = false; off(); });
  go('#/recite/2/3'); await wait();
  assert.deepEqual([open, url(), here], [false, '#/recite/2/3', 2]);
  await phoneBack();
  assert.equal(url(), '#/learn');
});
test('a choice in a sheet changes the page under it', async () => {
  await restart();
  go('#/recite/1/1');
  let off = () => {};
  off = cover(() => off());
  off(); go('#/recite/2/255', 'step'); await wait(12);
  assert.deepEqual([url(), here], ['#/recite/2/255', 1]);
  await phoneBack();
  assert.equal(url(), '#/');
});
test('“Forward” does not open a sheet that was closed', async () => {
  await restart();
  go('#/learn');
  const off = cover(() => {});
  off(); await wait();
  (g.history as History).go(1); await wait(12);
  assert.deepEqual([url(), here], ['#/learn', 1]);
});
test('an address that is typed becomes a page of its own', async () => {
  await restart();
  stack = [...stack.slice(0, here + 1), { state: null, url: '#/progress' }]; here++;
  listeners.popstate.forEach((f) => f({ state: null }));
  assert.equal(url(), '#/progress');
  await phoneBack();
  assert.equal(url(), '#/');
});
test('on a computer the settings are a tab, on a phone they belong to the first one', async () => {
  await restart();
  narrow = false;
  openTab('settings'); go('#/about'); openTab('settings'); await wait();
  assert.deepEqual([url(), here], ['#/settings', 1]);
  narrow = true;
  await restart();
  go('#/settings'); openTab('learn'); openTab('today'); await wait();
  assert.equal(url(), '#/settings');
});
test('the parts of the settings are one screen, and a phone goes back from them to the list', async () => {
  const { tabOf } = await import('../src/lib/nav.ts');
  assert.deepEqual([screenOf('#/settings'), screenOf('#/settings/reading'), screenOf('#/settings/app')], ['settings', 'settings/part', 'settings/part']);
  assert.deepEqual([tabOf('settings/part', true), tabOf('settings/part', false)], ['today', 'settings']);
  narrow = true;
  await restart();
  go('#/settings'); go('#/settings/reciter'); openTab('learn'); openTab('today'); await wait();
  assert.equal(url(), '#/settings/reciter');
  back('#/settings'); await wait(); assert.equal(url(), '#/settings');
  go('#/settings/app'); await phoneBack(); assert.equal(url(), '#/settings');
  narrow = false;
  await restart();
  // Beside their list nothing piles up, and the tab comes back to the part that was open.
  openTab('settings'); const n = here; go('#/settings/reciter', 'step'); go('#/about', 'step'); go('#/settings/app', 'step'); await wait();
  assert.deepEqual([url(), here], ['#/settings/app', n]);
  openTab('learn'); openTab('settings'); await wait(); assert.equal(url(), '#/settings/app');
  openTab('settings'); await wait(); assert.equal(url(), '#/settings');
  narrow = true;
});
test('so does the progress, and the books of the library belong together', async () => {
  await restart();
  go('#/progress'); openTab('hifz'); openTab('today'); await wait();
  assert.equal(url(), '#/progress');
  openTab('today'); await wait(); go('#/library'); go('#/hadith/bukhari'); go('#/hadith/bukhari/2/13'); openTab('mushaf'); openTab('today'); await wait();
  assert.equal(url(), '#/hadith/bukhari/2/13');
  back('#/hadith/bukhari'); await wait();
  assert.equal(url(), '#/hadith/bukhari');
  assert.deepEqual([screenOf('#/hadith/bukhari/2/13'), screenOf('#/hadith/bukhari/2')], ['chapter/bukhari/2', 'chapter/bukhari/2']);
});
test('what is recited from memory belongs to Memorize, and the mushaf stays where it was', async () => {
  await restart();
  openTab('mushaf'); note('#/mushaf/page/12'); openTab('hifz'); go('#/memory/67/5'); await wait();
  assert.deepEqual([screenOf(url()), tabOf(screenOf(url()), true)], ['memory', 'hifz']);
  openTab('mushaf'); await wait(); assert.equal(url(), '#/mushaf/page/12');
  openTab('hifz'); await wait(); assert.equal(url(), '#/memory/67/5');
  back('#/hifz'); await wait(); assert.equal(url(), '#/hifz');
  go('#/hifz/2'); go('#/memory/2/5'); await phoneBack(); assert.equal(url(), '#/hifz/2');
  assert.equal(tabOf('hifz/2', true), 'hifz');
});
test('the page for reviews is one screen, and belongs to the settings', async () => {
  const { tabOf } = await import('../src/lib/nav.ts');
  assert.deepEqual([screenOf('#/review'), screenOf('#/review/own/5')], ['review', 'review']);
  assert.deepEqual([tabOf('review', true), tabOf('review', false)], ['today', 'settings']);
});
test('from a card in the mushaf to a root, to a place of it, and the same way back', async () => {
  await restart();
  openTab('mushaf'); go('#/mushaf/7/154', 'step');
  let card = true; cover(() => { card = false; }, true);
  go('#/root/رحم/2'); await wait();
  assert.deepEqual([url(), screenOf(url()), tabOf(screenOf(url()), true), card], ['#/root/رحم/2', 'root/رحم', 'mushaf', true]);
  const root = here;
  go('#/root/رحم/3'); await wait(); // another word of it is no new place
  assert.deepEqual([url(), here], ['#/root/رحم/3', root]);
  go('#/places/رحم/3/2/218/12'); await wait();
  assert.equal(here, root + 1);
  for (const to of ['#/places/رحم/3/3/8/7', '#/places/رحم/3/3/74/2']) note(to); // from place to place
  assert.deepEqual([url(), here], ['#/places/رحم/3/3/74/2', root + 1]);
  await phoneBack();
  assert.deepEqual([url(), here, card], ['#/root/رحم/3', root, true]);
  await phoneBack();
  assert.deepEqual([url(), card], ['#/mushaf/7/154', true]);
  cover(() => { card = false; }, true); // the card lies over the page again, as it was left
  await phoneBack();
  assert.deepEqual([url(), card], ['#/mushaf/7/154', false]);
});
test('the name in the bar of the places leads back to the list, and piles up nothing', async () => {
  await restart();
  openTab('mushaf'); go('#/root/كتب'); await wait();
  const root = here;
  go('#/places/كتب/0/2/2/2'); await wait(); go('#/root/كتب'); await wait();
  assert.deepEqual([url(), here], ['#/root/كتب', root]);
});
test('“Read from here” opens the mushaf itself, and Back returns to the place', async () => {
  await restart();
  openTab('mushaf'); go('#/mushaf/page/50', 'step'); go('#/root/كتب'); await wait(); go('#/places/كتب/0/3/7/5'); await wait();
  const n = here;
  go('#/mushaf/3/7'); await wait();
  assert.deepEqual([url(), here], ['#/mushaf/3/7', n + 1]);
  await phoneBack();
  assert.deepEqual([url(), here], ['#/places/كتب/0/3/7/5', n]);
});
test('a card over a page without bars is only left when it leads to a root, while the bars come back', async () => {
  await restart();
  openTab('mushaf'); go('#/mushaf/2/53', 'step');
  let bars = false, card = true; cover(() => { bars = true; }); cover(() => { card = false; }, true);
  const n = here;
  go('#/root/كتب'); await wait();
  assert.deepEqual([url(), here, bars, card], ['#/root/كتب', n - 1, true, true]);
  await phoneBack();
  assert.deepEqual([url(), here, card], ['#/mushaf/2/53', n - 2, true]);
});
