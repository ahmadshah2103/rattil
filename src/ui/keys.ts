// The keyboard of a phone lies over the lower part of a page. While somebody writes, the app is as high as what is left, and its tabs make room.
// In the Android app the page itself becomes shorter, see `clear` in `src/lib/native.ts`.
import { phone, typing } from '../lib/native.ts';

/** Pixels that a view loses to a keyboard at the least. The bar of a browser takes less. */
const KEYS = 120;
const writes = () => !!document.activeElement?.matches('input:not([type=range], [type=checkbox]), textarea');

export function startKeys() {
  const view = window.visualViewport, root = document.documentElement;
  // A button at the foot leaves the focus where it is. Otherwise the keyboard goes, and the button moves away from under the finger.
  document.addEventListener('mousedown', (e) => { if (root.hasAttribute('data-typing') && (e.target as Element).closest('.foot-bar button')) e.preventDefault(); });
  if (phone || !view || !matchMedia('(pointer: coarse)').matches) return;
  let full = 0, width = 0;
  const look = () => {
    if (view.scale > 1.01) return;
    if (Math.abs(view.width - width) > 1) { width = view.width; full = 0; } // the phone was turned
    full = Math.max(full, view.height);
    const open = writes() && full - view.height > KEYS;
    typing(open, view.height);
    // Some browsers make the page shorter, others leave it as it is and push it up. A sheet makes room for itself.
    const covered = open && !document.querySelector('dialog[open]') ? Math.max(0, root.clientHeight - view.height) : 0;
    root.style.setProperty('--keyboard', `${Math.round(covered)}px`);
    if (covered) scrollTo(0, 0);
  };
  look();
  view.addEventListener('resize', look);
  document.addEventListener('focusin', look);
  document.addEventListener('focusout', () => setTimeout(look)); // the next field may have the focus by then
}
