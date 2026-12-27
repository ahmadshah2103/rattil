// Addresses of places in the Quran.
import { ref } from './quran.ts';

export const toVerse = (v: number) => `#/mushaf/${ref(v).replace(':', '/')}`;
export const toPage = (n: number) => `#/mushaf/page/${n}`;
/** The same page, with its words hidden from this verse on. */
export const toHidden = (v: number) => `${toVerse(v)}/hidden`;
/** This verse is to be recited from memory: that has a place of its own, where what comes of it is kept. */
export const toHeart = (v: number) => `#/memory/${ref(v).replace(':', '/')}`;
/** The words of a root and where they are. `n`: the so many-th of them, or 0 for all. */
export const toRoot = (key: string, n = 0) => `#/root/${encodeURIComponent(key)}${n ? `/${n}` : ''}`;
/** One of these places, on its page of the mushaf. */
export const toAmong = (key: string, n: number, v: number, w: number) => `#/places/${encodeURIComponent(key)}/${n}/${ref(v).replace(':', '/')}/${w + 1}`;
