import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hijri } from '../src/lib/hijri.ts';

test('the date of the Islamic calendar has the names of its own months', () => {
  assert.equal(hijri(new Date(2026, 11, 24)), '15 Rajab 1448');
  assert.equal(hijri(new Date(2026, 5, 17)).split(' ').slice(1).join(' '), 'Muḥarram 1448');
  const months = new Set(Array.from({ length: 12 }, (_, i) => hijri(new Date(2026, 6, 1 + Math.round(i * 29.53))).replace(/[\d ]+$|^\d+ /g, '')));
  assert.equal(months.size, 12);
});
