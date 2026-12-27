import assert from 'node:assert/strict';
import { test } from 'node:test';
import { V } from '../src/lib/engine/align.ts';
import { INNER } from '../src/lib/engine/decide.ts';
import { MelStream, MELS } from '../src/lib/engine/mel.ts';
import { hear, hearOutside } from '../src/lib/engine/model.ts';

test('when the model outside of the page stops, the page goes on with its own', async () => {
  const mel = new MelStream();
  mel.push(new Float32Array(16000).map((_, i) => Math.sin(i / 20) / 4));
  let first = 0, second = 0, sent = new Float32Array(0);
  const answer = (m: Float32Array) => new Float32Array((m.length / MELS / 2) * (V + INNER)).fill(-1), decide = async () => null;
  const own = async () => hearOutside({ hear: async (m) => { second++; assert.deepEqual(m, sent); return answer(m); }, decide }, async () => {});
  // As in the app, the numbers are handed over and gone afterwards.
  hearOutside({ hear: async (m) => { first++; sent = m.slice(); structuredClone(m.buffer, { transfer: [m.buffer] }); if (first > 1) throw new Error('stopped'); return answer(sent); }, decide }, own);
  assert.equal((await hear(mel, 0, 60)).lp[0], -1);
  const { T } = await hear(mel, 10, 70);
  assert.ok(T >= 30);
  await hear(mel, 10, 70);
  assert.deepEqual([first, second], [2, 2]);
});
