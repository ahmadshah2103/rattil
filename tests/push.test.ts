// Two fingers on a trackpad: whatever comes late, in one, or rolls on after they are gone, one push turns one page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Push } from '../src/ui/push.ts';

const MOVES = [2, 5, 9, 14, 20, 26, 30, 32, 32, 30, 28, 26];
type Ev = { t: number; dx: number; roll: boolean; first?: boolean };
/** Pushes as a system sends them: a tenth of a second of fingers, and then it rolls on until the next one, or until it has run out. */
function pushes(n: number, gap: number, size = 1, dir = 1): Ev[] {
  const all: Ev[] = [];
  for (let i = 0; i < n; i++) {
    let t = i * gap, v = 25 * size;
    MOVES.forEach((dx, j) => { all.push({ t, dx: dir * dx * size, roll: false, first: !j }); t += 8; });
    while (v > 0.6 && (i === n - 1 || t < (i + 1) * gap - 16)) { all.push({ t, dx: dir * v, roll: true }); v *= 0.955; t += 8; }
  }
  return all;
}
/** One that turns pages, with a clock of its own. */
function book() {
  const waits = new Map<number, { at: number; f: () => void }>(), did = { takes: 0, lifts: [] as number[], overs: [] as number[], moves: [] as number[] };
  let now = 0, ids = 0;
  const run = (t: number) => { for (;;) { const next = [...waits].filter(([, w]) => w.at <= t).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; waits.delete(next[0]); now = next[1].at; next[1].f(); } now = t; };
  const p = new Push({ take: () => { did.takes++; }, move: (dx) => { did.moves.push(dx); }, lift: (v) => { did.lifts.push(v); } }, (d) => { did.overs.push(d); }, () => true, (f, ms) => { waits.set(++ids, { at: now + ms, f }); return ids; }, (id) => { waits.delete(id); });
  return { p, did, run, now: () => now };
}

for (const gap of [1500, 700, 450]) for (const size of [0.5, 1, 2]) test(`read from the speed: one page for each push, every ${gap} ms, ${size} times as strong`, () => {
  const b = book();
  for (const e of pushes(6, gap, size)) { b.run(e.t); assert.ok(b.p.heard(0, 0, e.dx, 0, e.t, e.t)); }
  b.run(1e6);
  assert.equal(b.did.takes, 6);
  assert.ok(b.did.lifts.length === 6 && b.did.lifts.every((v) => v > 0.3), `thrown: ${b.did.lifts}`);
});

test('a page that is busy hears of many of them in one, and still turns one page for each push', () => {
  for (const [from, to] of [[90, 260], [300, 620], [650, 1000]]) {
    const b = book();
    let sum = 0, last = 0;
    for (const e of pushes(3, 1400)) { // whatever comes in that time comes at its end, as one
      if (e.t >= from && e.t < to) { sum += e.dx; last = e.t; continue; }
      if (sum) { b.run(to); b.p.heard(0, 0, sum, 0, last, to); sum = 0; }
      b.run(e.t); b.p.heard(0, 0, e.dx, 0, e.t, e.t);
    }
    b.run(1e6);
    assert.equal(b.did.takes, 3, `busy from ${from} to ${to}`);
  }
});

test('fingers that come to rest hold the page, and let go of it slowly', () => {
  const b = book();
  for (let i = 0; i < 10; i++) { b.run(i * 16); b.p.heard(0, 0, 3, 0, i * 16, i * 16); }
  b.run(1e6);
  assert.deepEqual([b.did.takes, b.did.lifts], [1, [0]]);
});

test('up and down is left to the wheel where nobody tells of fingers', () => {
  const b = book();
  assert.equal(b.p.heard(0, 0, 0, 40, 0, 0), false);
  assert.equal(b.p.heard(0, 0, 10, 10, 20, 20), false);
});

/** The same pushes, with what the app tells. */
const told = (b: ReturnType<typeof book>, all: Ev[], turn: (dx: number) => [number, number]) => {
  let down = false;
  for (const e of all) {
    b.run(e.t);
    if (e.first) { b.p.tell({ is: 'down', x: 0, y: 0 }, e.t); down = true; }
    if (!e.roll) { const [dx, dy] = turn(e.dx); b.p.tell({ is: 'move', dx, dy }, e.t); } else if (down) { b.p.tell({ is: 'up', speed: 3 }, e.t); b.p.tell({ is: 'rolls' }, e.t); down = false; }
    assert.ok(b.p.heard(0, 0, ...turn(e.dx), e.t, e.t), 'what the page hears of besides is the same once more');
  }
  b.p.tell({ is: 'rests' }, b.now());
};
test('told by the app: one page for each push, however quickly they come', () => {
  for (const gap of [1500, 500, 200, 130]) {
    const b = book();
    told(b, pushes(6, gap), (dx) => [dx, 0]);
    assert.deepEqual([b.did.takes, b.did.lifts], [6, [3, 3, 3, 3, 3, 3]]);
    assert.equal(b.did.moves.at(-1), MOVES.reduce((a, b) => a + b), 'and it goes exactly as far as they did');
  }
});
test('told by the app: a push up or down turns one page too', () => {
  const b = book();
  told(b, pushes(4, 600), (dx) => [0, -dx]);
  assert.deepEqual([b.did.takes, b.did.overs], [0, [1, 1, 1, 1]]);
});
test('after the fingers, a wheel turns pages again', () => {
  const b = book();
  told(b, pushes(1, 600), (dx) => [dx, 0]);
  assert.equal(b.p.heard(0, 0, 0, 100, b.now() + 100, b.now() + 100), true);
  assert.equal(b.p.heard(0, 0, 0, 100, b.now() + 700, b.now() + 700), false);
  b.p.tell({ is: 'rolls' }, b.now()); // and also when nobody says that it has come to rest
  assert.equal(b.p.heard(0, 0, 0, 100, b.now() + 5000, b.now() + 5000), false);
});
test('a page that was turned all the way is not turned again by the same push', () => {
  const b = book();
  b.p.tell({ is: 'down', x: 0, y: 0 }, 0); b.p.tell({ is: 'move', dx: 50, dy: 0 }, 10); b.p.drop(); b.p.tell({ is: 'move', dx: 500, dy: 0 }, 20); b.p.tell({ is: 'up', speed: 9 }, 30);
  assert.deepEqual([b.did.takes, b.did.moves, b.did.lifts], [1, [50], []]);
});
