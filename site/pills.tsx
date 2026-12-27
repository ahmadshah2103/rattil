// Pills that stand in the text of a page, as `<span data-pill="four 4 2">`: the family, the counts, and how many of them are full.
import { createRoot } from 'react-dom/client';
import type { Family } from '../src/lib/rules.ts';
import { Pill } from '../src/ui/pill.tsx';

for (const el of document.querySelectorAll<HTMLElement>('[data-pill]')) { const [family, n, value] = el.dataset.pill!.split(' '); createRoot(el).render(<Pill family={family as Family} n={+n} value={+value} />); }
