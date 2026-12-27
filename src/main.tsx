import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/readex-pro/index.css';
import '@fontsource/scheherazade-new/arabic-400.css';
import '@fontsource/amiri-quran/arabic-400.css';
import './styles.css';
import { App } from './App.tsx';
import { Guard } from './ui/guard.tsx';
import { openJournal } from './lib/journal.ts';
import { loadQuran } from './lib/quran.ts';
import { loadProgress } from './lib/store.ts';
import { loadMemory } from './lib/arabic/memory.ts';
import { loadKhatmahs } from './lib/khatmah.ts';
import { loadHifz } from './lib/hifz.ts';
import { loadSamples } from './lib/samples.ts';
import { loadReviews } from './lib/review/reviews.ts';
import { prepareLetters } from './ui/letters.ts';
import { loadFonts } from './ui/fonts.ts';
import { native, showWindow, SYSTEM } from './lib/native.ts';
import { version } from '../package.json';
import { startNav } from './lib/nav.ts';
import { startKeys } from './ui/keys.ts';
import { startOffline } from './lib/offline.ts';
import { arrived, startUpdates } from './lib/update.ts';
import { startRemote } from './lib/remote.ts';
import { startKept } from './lib/kept.ts';
import { startSections } from './lib/sections.ts';

const back = arrived();
startNav();
startKeys();
const root = createRoot(document.getElementById('root')!);
Promise.all([loadQuran(), loadProgress(), loadMemory(), loadKhatmahs(), loadHifz(), loadSamples(), loadReviews().catch(() => {}), prepareLetters().catch(() => {}), loadFonts()]).then(
  () => { startSections(); openJournal(version, native ? `app on ${SYSTEM}` : `browser on ${SYSTEM}`); root.render(<StrictMode><Guard><App /></Guard></StrictMode>); },
  (e: unknown) => root.render(<div className="page"><h1>Rattil could not start</h1><p className="muted" style={{ marginTop: 12 }}>{e instanceof Error ? e.message : 'The Quran text did not load.'} Reload the page to try again.</p></div>),
).finally(() => void showWindow(back));
// In a window of its own, “Back” and “Reload” have no place in the menu of the right mouse button. Copying and pasting do.
if (native) addEventListener('contextmenu', (e) => { if (!(e.target as Element).closest('input, pre') && !getSelection()?.toString()) e.preventDefault(); });
// Nor does a long press on a phone open the menu for links on a tab or a card.
else addEventListener('contextmenu', (e) => { if ((e as PointerEvent).pointerType === 'touch' && (e.target as Element).closest('a[href^="#"], button')) e.preventDefault(); });
startOffline();
startRemote();
startKept();
startUpdates();
