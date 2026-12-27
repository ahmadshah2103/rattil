// All fonts are here before the first page is. A font that comes later costs much more than its loading: WebKit then lays out and draws
// anew every text there is, and with some pages of the mushaf written that takes most of a second.
import { native } from '../lib/native.ts';

/** On the device they take a moment. From a server they can take long, and then nobody should look at an empty page because of them. */
const PATIENCE = native ? 1500 : 300;
export const loadFonts = () => {
  if (!('fonts' in document)) return Promise.resolve();
  const all = [...document.fonts].filter((f) => !/1EA0/i.test(f.unicodeRange)).map((f) => f.load().catch(() => { /* then the page has other letters */ })); // that one is for Vietnamese
  return Promise.race([Promise.all(all), new Promise((r) => setTimeout(r, PATIENCE))]).then(() => {});
};
