// What is said when the microphone cannot be opened, and where it can be allowed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { problemOf } from '../src/lib/mic.ts';

const no = (name: string, message = '') => Object.assign(new Error(message), { name });
const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const told = (e: Error, app: boolean, system: string, agent = CHROME) => { const p = problemOf(e, app, system, agent); return [p.why, p.bySystem, p.message]; };

test('in the app it is the system that decides about the microphone', () => {
  assert.deepEqual(told(no('NotAllowedError'), true, 'mac'), ['denied', true, 'The microphone is blocked.']);
  assert.deepEqual(told(no('NotAllowedError'), true, 'phone'), ['denied', true, 'The microphone is blocked.']);
  // a Linux system has no page for it that could be opened
  assert.deepEqual(told(no('NotAllowedError'), true, 'other'), ['denied', true, 'The microphone is blocked. Allow it in the settings of your system.']);
});
test('in a browser it is mostly the browser, and it says when it is the system', () => {
  assert.deepEqual(told(no('NotAllowedError', 'Permission denied'), false, 'mac'), ['denied', false, 'The microphone is blocked. Allow it at the left of the address bar.']);
  assert.deepEqual(told(no('NotAllowedError', 'Permission denied by system'), false, 'mac'), ['denied', true, 'Your computer blocks the microphone for this browser.']);
  assert.match(problemOf(no('NotAllowedError'), false, 'mac', SAFARI).message, /in the Safari menu/);
  assert.match(problemOf(no('NotAllowedError'), false, 'other', IPHONE).message, /under Website Settings/);
  assert.deepEqual(told(no('NotAllowedError', 'Permission dismissed'), false, 'windows').slice(0, 2), ['asked', false]);
});
test('Windows says of a blocked microphone that it is in use', () => {
  assert.deepEqual(told(no('NotReadableError'), true, 'windows').slice(0, 2), ['other', true]);
  assert.deepEqual(told(no('NotReadableError'), true, 'mac').slice(0, 2), ['other', false]);
  assert.equal(told(no('NotFoundError'), true, 'windows')[0], 'none');
});
