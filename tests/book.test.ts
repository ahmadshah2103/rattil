import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitPage, type Bars, type Room } from '../src/lib/book.ts';
import { WIDE } from '../src/lib/print.ts';

const room = (w: number, h: number, top = 0, bottom = 0, left = 0, right = 0): Room => ({ w, h, top, bottom, left, right });
const phone = (r: Room): Bars => ({ top: 56 + r.top, bottom: 122 + r.bottom, left: r.left });
const SCREENS: [string, Room, 1 | 2, Bars][] = [
  ...([['small', room(320, 460)], ['narrow', room(360, 560)], ['phone in a browser', room(390, 664)], ['phone as an app', room(390, 844, 47, 34)], ['long phone', room(412, 915, 24, 24)], ['tablet', room(820, 1180, 24, 20)]] as [string, Room][]).map(([n, r]): [string, Room, 1, Bars] => [n, r, 1, phone(r)]),
  ['tablet on its side', room(1180, 820), 2, { top: 60, bottom: 76, left: 224 }], ['laptop', room(1280, 720), 2, { top: 60, bottom: 76, left: 224 }], ['large', room(1920, 1080), 2, { top: 60, bottom: 76, left: 224 }],
];
test('a page fits the screen, and between the bars', () => {
  for (const [name, r, n, bars] of SCREENS) {
    const x = fitPage(r, bars, n), wide = n * (WIDE * x.f + 2 * x.pad), high = x.head + x.foot + 15 * x.line * x.f;
    assert.ok(wide <= r.w - r.left - r.right + 0.5, `${name}: not wider than the screen`);
    if (x.tall) continue;
    assert.ok(high <= r.h - r.top - r.bottom + 0.5, `${name}: not higher`);
    const midX = (r.left + r.w - r.right) / 2 + x.dx, midY = (r.top + r.h - r.bottom) / 2 + x.dy;
    assert.ok(midY - (high * x.s) / 2 >= bars.top + 9 && midY + (high * x.s) / 2 <= r.h - bars.bottom - 9, `${name}: between the bars`);
    assert.ok(midX - (wide * x.s) / 2 >= bars.left + 9 && midX + (wide * x.s) / 2 <= r.w - r.right - 9, `${name}: beside the menu`);
  }
});
test('the letters are large enough to read', () => {
  for (const [name, r, n, bars] of SCREENS) { const x = fitPage(r, bars, n); assert.ok(x.f >= 18, `${name}: ${x.f}`); }
  assert.ok(fitPage(room(844, 390), { top: 56, bottom: 122, left: 0 }, 1).tall, 'a phone on its side shows the page wide, and moves it');
});
test('a long phone is filled', () => {
  const r = room(390, 844, 47, 34), x = fitPage(r, phone(r), 1);
  assert.ok(x.head + x.foot + 15 * x.line * x.f > 0.94 * (844 - 47 - 34));
});
test('a page that is moved up and down is not behind the menu at the side', () => {
  for (const [name, r] of [['large phone on its side', room(932, 430, 0, 21, 59, 59)], ['low window', room(1100, 500)], ['just wide enough for the menu', room(861, 400)]] as [string, Room][]) {
    const left = 224 + r.left, x = fitPage(r, { top: 56, bottom: 76 + r.bottom, left }, 1), wide = WIDE * x.f + 2 * x.pad, mid = (r.left + r.w - r.right) / 2 + x.dx;
    assert.ok(x.tall, name);
    assert.ok(mid - wide / 2 >= left && mid + wide / 2 <= r.w - r.right, `${name}: from ${mid - wide / 2} to ${mid + wide / 2}`);
  }
});
test('beside a page there is room for its sign, and without the bars it never reaches the letters', () => {
  for (const [name, r, n, bars] of SCREENS) {
    const x = fitPage(r, bars, n), wide = n * (WIDE * x.f + 2 * x.pad), w = r.w - r.left - r.right;
    if (!x.tall) assert.ok((r.w - bars.left - r.right - wide * x.s) / 2 >= (x.sign + 4) * x.s, `${name}: between the page and the edge of the screen`);
    assert.ok(x.sign * x.s >= 18, `${name}: large enough to be seen, ${x.sign * x.s}`);
    const beside = Math.max(0, (w - wide) / 2);
    assert.ok(x.out >= x.sign - 0.6 * x.pad && x.out <= x.sign + 4.01, `${name}: at most as much of it lies on the page as no letter needs`);
    assert.ok(x.out - x.sign <= beside + 0.01 || x.out <= beside + x.sign, `${name}: some of it can be seen`);
  }
});
