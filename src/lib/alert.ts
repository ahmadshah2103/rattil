// Says that a word was wrong, without words: a phone shakes, and there are two soft notes.
import { chime } from './sound.ts';
import { getSettings } from './store.ts';

/** A device without a motor may have the function all the same, and nothing happens. */
export const canShake = () => typeof navigator !== 'undefined' && 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;
export function alarm() {
  const s = getSettings();
  if (s.shake) navigator.vibrate?.([80, 70, 80]);
  if (s.chime) chime();
}
