// The settings: a list of parts, and a page for each. On a wide screen they stand side by side.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AudioLines, BookOpen, ChartNoAxesColumn, ChevronRight, Clock, CloudDownload, Download, Info, Languages, MapPin, Mic, RefreshCw, Upload, Volume2, type LucideIcon } from 'lucide-react';
import { Seg, Switch, Told, useWidth } from '../ui/bits.tsx';
import { toTop } from '../ui/screen.tsx';
import { Back, Bar, Exit } from '../ui/bar.tsx';
import { Reciters } from '../ui/listen.tsx';
import { PlaceSheet, TimesBy } from '../ui/prayer.tsx';
import { Offline } from '../ui/offline.tsx';
import { Colours, Scripts, Sections, Size } from '../ui/look.tsx';
import { TRANSLATIONS, type TranslationId } from '../lib/quran.ts';
import { reciterOf } from '../lib/reciters.ts';
import { native, saveFile } from '../lib/native.ts';
import { makeCopy, takeCopy } from '../lib/copy.ts';
import { allBefore, forgetBefore, type Before } from '../lib/before.ts';
import { forgetJournal } from '../lib/journal.ts';
import { told, twin, type Text } from '../lib/told.ts';
import { forgetAll, save, useSettings } from '../lib/store.ts';
import { forgetArabic } from '../lib/arabic/memory.ts';
import { forgetKhatmahs } from '../lib/khatmah.ts';
import { forgetHifz } from '../lib/hifz.ts';
import { allSamples, forgetSamples, HOUR, parts, samplesFile, tidySamples, useSamples } from '../lib/samples.ts';
import { forgetReviewing, isReviewed, keyOfOwn, reviewer, useReviews } from '../lib/review/reviews.ts';
import { go } from '../lib/nav.ts';
import { bitsOfText, isAfter, type Legal, SINCE } from '../lib/legal.ts';
import { forgetLeft } from '../lib/way.ts';
import { useUpdate } from '../lib/update.ts';
import { Version } from '../ui/update.tsx';
import { repository, version } from '../../package.json';

const Row = ({ name, note, children }: { name: string; note?: Text; children: ReactNode }) => <div className="set"><div><h3>{name}</h3>{note && <p className="small muted"><Told t={note} /></p>}</div>{children}</div>;

/** The parts of the settings, each with a page of its own. What the reader sees and hears comes first, what is about the app last. */
const PARTS: { id: string; name: string; icon: LucideIcon; Page: () => ReactNode }[] = [
  { id: 'reading', name: 'Reading', icon: BookOpen, Page: Reading },
  { id: 'recitation', name: 'Your recitation', icon: Mic, Page: Recitation },
  { id: 'reciter', name: 'Reciter', icon: Volume2, Page: Reciters },
  { id: 'arabic', name: 'Arabic lessons', icon: Languages, Page: Lessons },
  { id: 'prayer', name: 'Prayer times', icon: Clock, Page: Prayer },
  { id: 'offline', name: 'Offline', icon: CloudDownload, Page: Offline },
  { id: 'recordings', name: 'Recordings', icon: AudioLines, Page: Training },
  { id: 'progress', name: 'Your progress', icon: ChartNoAxesColumn, Page: Kept },
  { id: 'app', name: 'Updates', icon: RefreshCw, Page: Device },
];
const ABOUT = { id: 'about', name: 'About', icon: Info };
const linkTo = (id: string) => (id === 'about' ? '#/about' : `#/settings/${id}`);
/** From here on there is room for the list beside a part. */
const ROOMY = 1000;
/** With the list, going from part to part is a step on one page. The part that was chosen last there keeps the keyboard. */
let chose = false;
function List({ now }: { now: string }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => { if (chose) ref.current?.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true }); chose = false; }, [now]);
  return (
    <nav ref={ref} className="rail parts" aria-label="Settings">
      <h2>Settings</h2>
      {[...PARTS, ABOUT].map((x) => <a key={x.id} href={linkTo(x.id)} data-step="" aria-current={x.id === now ? 'page' : undefined} onClick={() => { chose = x.id !== now; }}><x.icon />{x.name}</a>)}
    </nav>
  );
}
/** A part, with the list beside it where there is room. */
function Beside({ now, title, children }: { now: string; title: string; children: ReactNode }) {
  const roomy = useWidth() >= ROOMY, box = useRef<HTMLDivElement>(null), was = useRef(now);
  useLayoutEffect(() => { if (was.current !== now) { was.current = now; toTop(box.current); } }, [now]);
  return (
    <div className={`course${roomy ? ' with-parts' : ''}`}>
      {roomy && <List now={now} />}
      <div ref={box} className="page"><Bar back={roomy ? <Exit /> : <Back to="#/settings" />} title={title} />{children}</div>
    </div>
  );
}
/** `at`: the part that is open. A phone shows the list first. */
export function Settings({ at }: { at: string }) {
  const roomy = useWidth() >= ROOMY, part = PARTS.find((x) => x.id === at) ?? (roomy ? PARTS[0] : null);
  return part ? <Beside now={part.id} title={part.name}><div key={part.id} className="stack part"><part.Page /></div></Beside> : <Overview />;
}
function Overview() {
  const s = useSettings(), u = useUpdate(), says: Record<string, string | undefined> = { reciter: reciterOf(s.reciter).name, prayer: s.city?.name, app: u.at === 'none' || u.at === 'done' ? version : u.at === 'failed' ? 'Update failed' : 'Update' };
  return (
    <div className="page"><Bar back={<Exit />} title="Settings" />
      <nav className="list overview" aria-label="Settings">{[...PARTS, ABOUT].map((x) => <a key={x.id} className="item" href={linkTo(x.id)}><x.icon className="lead-i" /><span className="grow">{x.name}</span>{says[x.id] && <span className="small muted">{says[x.id]}</span>}<ChevronRight /></a>)}</nav>
    </div>
  );
}

function Reading() {
  const s = useSettings();
  return (
    <>
      <Scripts />
      <Row name="Translation"><div className="row"><select className="field" value={s.translation} aria-label="Translation" onChange={(e) => save({ translation: e.target.value as TranslationId })}>{TRANSLATIONS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select><Switch on={s.showTranslation} onChange={(showTranslation) => save({ showTranslation })} label="Show the translation" /></div></Row>
      <Row name="Theme"><Seg label="Theme" value={s.theme} onChange={(theme) => save({ theme })} options={[{ id: 'auto', name: 'Auto' }, { id: 'light', name: 'Light' }, { id: 'dark', name: 'Dark' }]} /></Row>
      <Size />
      <Sections />
      <Colours />
    </>
  );
}
function Recitation() {
  const s = useSettings(), [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => void navigator.mediaDevices?.enumerateDevices().then((d) => setMics(d.filter((x) => x.kind === 'audioinput' && x.deviceId && x.label))), []);
  return (
    <>
      <Row name="Hands-free" note="Listens on from verse to verse"><Switch on={s.auto} onChange={(auto) => save({ auto })} label="Hands-free" /></Row>
      {mics.length > 1 && <Row name="Microphone"><select className="field" value={s.mic} aria-label="Microphone" onChange={(e) => save({ mic: e.target.value })}><option value="">Default</option>{mics.map((m) => <option key={m.deviceId} value={m.deviceId}>{m.label}</option>)}</select></Row>}
      <h2>Way of reading</h2>
      <p className="muted">Ḥafṣ ʿan ʿĀṣim</p>
      <Row name="Hamza in the same word" note={told`${twin('jāʾa', 'جَآءَ')}`}><Seg label="Connected hold" value={s.way.muttasil} onChange={(muttasil) => save({ way: { ...s.way, muttasil } })} options={[{ id: 4, name: '4 counts' }, { id: 5, name: '5' }]} /></Row>
      <Row name="Hamza in the next word" note={told`${twin('innā aʿṭaynāka', 'إِنَّآ أَعْطَيْنَـٰكَ')}`}><Seg label="Separated hold" value={s.way.munfasil} onChange={(munfasil) => save({ way: { ...s.way, munfasil } })} options={[{ id: 2, name: '2 counts' }, { id: 4, name: '4' }, { id: 5, name: '5' }]} /></Row>
      <Row name="Before a stop"><Seg label="Stopping hold" value={s.way.arid} onChange={(arid) => save({ way: { ...s.way, arid } })} options={[{ id: 2, name: '2 counts' }, { id: 4, name: '4' }, { id: 6, name: '6' }]} /></Row>
    </>
  );
}
function Lessons() {
  const s = useSettings();
  return <Row name="Give a meaning by"><Seg label="Give a meaning by" value={s.answer} onChange={(answer) => save({ answer })} options={[{ id: 'own', name: 'Writing or speaking' }, { id: 'choices', name: 'Choosing' }]} /></Row>;
}
function Prayer() {
  const s = useSettings(), [place, setPlace] = useState(false);
  return (
    <>
      <Row name="Place"><button className="btn" onClick={() => setPlace(true)}><MapPin />{s.city?.name ?? 'Choose a place'}</button></Row>
      <TimesBy />
      <PlaceSheet open={place} onClose={() => setPlace(false)} />
    </>
  );
}
function Kept() {
  const s = useSettings(), [ask, setAsk] = useState(false);
  return (
    <>
      <Row name="Journal" note="What you recite and answer, noted on this device only"><Switch on={s.journal} onChange={(journal) => save({ journal })} label="Journal" /></Row>
      <Copies />
      <Row name="Progress, recordings and journal">
        {ask ? <div className="row wrap"><button className="btn danger" onClick={() => { void forgetAll(); void forgetArabic(); void forgetJournal(); void forgetKhatmahs(); void forgetHifz(); void forgetSamples().then(forgetReviewing); void forgetBefore(); forgetLeft(); save({ lessons: {}, steps: {} }); setAsk(false); }}>Delete for good</button><button className="btn quiet" onClick={() => setAsk(false)}>Keep</button></div> : <button className="btn" onClick={() => setAsk(true)}>Delete</button>}
      </Row>
    </>
  );
}
function Device() {
  const s = useSettings();
  return (
    <>
      <Version canLook={native} />
      {native && <Row name="Look by itself" note="Asks GitHub a few times a day"><Switch on={s.updates} onChange={(updates) => save({ updates })} label="Look for new versions by itself" /></Row>}
    </>
  );
}

/** Recordings that are kept to teach the listening models later: only when somebody wants that, and only here. */
function Training() {
  const s = useSettings(), turn = useSamples(), list = useMemo(allSamples, [turn]), files = useMemo(parts, [turn]), [next, setNext] = useState(0), [said, setSaid] = useState(''), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false);
  useReviews();
  const seconds = list.reduce((n, x) => n + x.seconds, 0), reviewed = list.filter((x) => isReviewed(keyOfOwn(x.id))), held = reviewed.reduce((n, x) => n + x.seconds, 0), told = list.reduce((n, x) => n + x.answers.length + (x.fair === undefined ? 0 : 1), 0), k = Math.min(next, Math.max(0, files.length - 1));
  const store = async () => {
    setBusy(true); setSaid('');
    try { setSaid(await saveFile(`rattil-training-${new Date().toLocaleDateString('sv')}${files.length > 1 ? `-${k + 1}` : ''}.tar`, await samplesFile(files[k])) || 'Saved'); setNext((k + 1) % files.length); } catch { setSaid('It could not be saved'); }
    setBusy(false);
  };
  return (
    <>
      <Row name="Record what I recite along" note="With the microphone in the mushaf"><Switch on={s.record} onChange={(record) => save({ record })} label="Record what I recite along" /></Row>
      <Row name="Recordings for training" note="To teach the listening models later. They stay on this device until you save them."><Switch on={s.train} onChange={(train) => save({ train })} label="Recordings for training" /></Row>
      {(s.train || s.record) && <Row name="Keep at most"><select className="field num" value={s.hours} aria-label="Keep at most" onChange={(e) => { save({ hours: +e.target.value }); void tidySamples(); }}>{[1, 5, 20].map((h) => <option key={h} value={h}>{h} {h === 1 ? 'hour' : 'hours'}, {h * HOUR < 1e9 ? `${Math.round((h * HOUR) / 1e6)} MB` : `${((h * HOUR) / 1e9).toFixed(1)} GB`}</option>)}</select></Row>}
      {list.length > 0 && <div>
        <Row name={seconds < 5400 ? `${Math.max(1, Math.round(seconds / 60))} min kept` : `${(seconds / 3600).toFixed(1)} hours kept`} note={told ? `${told} ${told === 1 ? 'answer' : 'answers'} from you` : undefined}>
          {ask ? <div className="row wrap"><button className="btn danger" onClick={() => { void forgetSamples(); setAsk(false); }}>Delete for good</button><button className="btn quiet" onClick={() => setAsk(false)}>Keep</button></div>
            : <div className="row wrap"><a className="btn" href="#/progress/recordings">See them</a><button className="btn" disabled={busy} onClick={() => void store()}><Download />{files.length > 1 ? `Save ${k + 1} of ${files.length}` : 'Save'}</button><button className="btn" onClick={() => setAsk(true)}>Delete</button></div>}
        </Row>
        <p className="small muted" role="status">{said}</p>
        {ask && reviewed.length > 0 && <p className="small muted">What was said about {reviewed.length} of them in reviews goes as well.</p>}
        {held > s.hours * 3600 * 0.9 && <p className="small muted">Reviewed recordings are never deleted by themselves, and take up nearly all of this. New ones will not stay for long.</p>}
      </div>}
      {reviewer().shown && <Row name="Review recordings" note="For those who work on the app"><a className="btn" href="#/review">Open<ChevronRight /></a></Row>}
    </>
  );
}
const DONE = 'Everything from the copy is here.';
/** A file with all that was reached, and the way back from it. */
function Copies() {
  const file = useRef<HTMLInputElement>(null), [said, setSaid] = useState(''), [before, setBefore] = useState<Before[]>([]), [pick, setPick] = useState(0);
  useEffect(() => void allBefore().then(setBefore), []);
  const run = (f: () => Promise<string>) => { setSaid(''); f().then(setSaid, (e: unknown) => setSaid(e instanceof Error ? e.message : 'It did not work.')); };
  return (
    <div>
      <Row name="Copy" note="Without the recordings">
        <div className="row wrap">
          <button className="btn" onClick={() => run(async () => saveFile(`rattil-${new Date().toLocaleDateString('sv')}.json`, await makeCopy(version)))}><Download />Save</button>
          <button className="btn" onClick={() => file.current?.click()}><Upload />Load</button>
        </div>
      </Row>
      {before.length > 0 && <Row name="Before an update" note="Kept by itself">
        <div className="row wrap">
          <select className="field num" value={pick} aria-label="Which copy" onChange={(e) => setPick(+e.target.value)}>{before.map((b, i) => <option key={b.id} value={i}>{new Date(b.at).toLocaleString('en', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</option>)}</select>
          <button className="btn" onClick={() => run(async () => { await takeCopy(new Blob([before[pick].text])); return DONE; })}><Upload />Load</button>
        </div>
      </Row>}
      <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Load a copy" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(async () => { await takeCopy(f); return DONE; }); }} />
      <p className="small muted" role="status">{said}</p>
    </div>
  );
}

/** A notice or licence that comes with the app, word for word. */
function Notice({ name, from }: { name: string; from: string }) {
  const [text, setText] = useState('');
  return <details className="notice" onToggle={(e) => { if (e.currentTarget.open && !text) void fetch(from).then((r) => r.text()).then((t) => setText(t.trim())).catch(() => setText('It could not be read.')); }}><summary>{name}</summary><pre tabIndex={0}>{text}</pre></details>;
}
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;
const Source = ({ of, children }: { of: string; children: ReactNode }) => <div><dt>{of}</dt><dd>{children}</dd></div>;
const HOME = repository.url.replace(/^git\+|\.git$/g, '');
const Written = ({ t }: { t: string }) => bitsOfText(t).map((x, i) => (typeof x === 'string' ? x : 'b' in x ? <b key={i}>{x.b}</b> : x.to.startsWith('#') ? <a key={i} href={x.to}>{x.a}</a> : <Out key={i} href={x.to.replace('%REPO%', HOME)}>{x.a}</Out>));
/** The privacy policy, or the terms of use. */
export function LegalPage({ of }: { of: Legal }) {
  const list = (l?: string[]) => l && <ul>{l.map((t) => <li key={t}><Written t={t} /></li>)}</ul>, all = (p?: string[]) => p?.map((t) => <p key={t}><Written t={t} /></p>);
  return (
    <div className="page"><Bar back={<Back to="#/about" />} title={of.name} />
      <div className="stack loose prose" style={{ maxWidth: '68ch' }}>
        <p className="small muted">Since {SINCE}</p>
        {of.parts.map((x) => <section key={x.h} className="stack tight"><h2>{x.h}</h2>{isAfter(x) ? <>{list(x.l)}{all(x.p)}</> : <>{all(x.p)}{list(x.l)}</>}</section>)}
      </div>
    </div>
  );
}
export function About() {
  // In an app there is no line for an address. Whoever works on it presses the version five times.
  const times = useRef(0), press = () => { if (++times.current === 5) { times.current = 0; go('#/review'); } };
  return (
    <Beside now="about" title="About Rattil">
      <div className="stack loose prose" style={{ maxWidth: '68ch' }}>
        <p className="muted">“…and recite the Quran with measured recitation.” 73:4</p>
        <section className="stack tight"><h2>What it checks</h2>
          <p>Your words, clear slips of a letter or vowel, and the length of each hold and hum. Not how well a letter is formed.</p>
          <p>It can be wrong. A teacher has the last word.</p></section>
        <section className="stack tight"><h2>Your voice</h2><p>It never leaves this device, and neither does a record of what you do. There is no account. See the <a href="#/about/privacy">privacy policy</a> and the <a href="#/about/terms">terms of use</a>.</p></section>
        <section className="stack tight"><h2>About the maker</h2><p>Rattil is made by Ahmad Shah. If it helps you, please make dua for the maker.</p></section>
        <section className="stack tight"><h2>Sources</h2>
          <dl className="sources">
            <Source of="Quran text"><Out href="https://tanzil.net">Tanzil</Out> Uthmani 1.1, © Tanzil Project, <Out href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</Out>. Shown unchanged; the pages of the mushaf have the signs of their print. <Notice name="Notice" from="./data/TANZIL-LICENCE.txt" /></Source>
            <Source of="Translations">Saheeh International, Pickthall and Talal Itani, from <Out href="https://tanzil.net/trans/">Tanzil</Out>, for non-commercial use</Source>
            <Source of="Pages of the mushaf">The 1441H pages: <Out href="https://qurancomplex.gov.sa/mushaf-printing">King Fahd Glorious Quran Printing Complex</Out>, whose digital mushaf may be used freely in programs. Lines: QUL, <Out href="https://qul.tarteel.ai/resources/mushaf-layout/kfgqpc-v4-layout-1441h-print?tab=licence">1441H</Out> and <Out href="https://qul.tarteel.ai/resources/mushaf-layout/kfgqpc-v1-layout-1405h-print?tab=licence">1405H</Out>, <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>, through <Out href="https://github.com/DigitalKhatt/digitalkhatt-js">DigitalKhatt</Out>, MIT, which also has the signs for stopping. Juz and their eighths: Tanzil</Source>
            <Source of="Sections"><Out href="https://github.com/ashamsITQAN/unwan">al-Unwan</Out> by Ahmad Mahmoud Shams, after the doctoral thesis of Dr. Muna al-Suwailmi. Still being reviewed. Openings without a subject go with the first section here</Source>
            <Source of="Word meanings">Quran data provided by <Out href="https://quran.foundation/">Quran Foundation</Out></Source>
            <Source of="Word meanings in Arabic"><Out href="https://qurancomplex.gov.sa/quran-dev/">الميسر في غريب القرآن الكريم</Out>, King Fahd Glorious Quran Printing Complex</Source>
            <Source of="Word forms, roots"><Out href="https://corpus.quran.com">Quranic Arabic Corpus</Out>, by way of <Out href="https://github.com/mustafa0x/quran-morphology">quran-morphology</Out>, <Out href="https://corpus.quran.com/license.jsp">GNU GPL</Out></Source>
            <Source of="Words in a sentence"><Out href="https://doi.org/10.17632/rk96pn66m4.1">Quranic</Out> by Nashir, Alqubaty, Al-onazi, Al-Shargabi, Nour and Mohsen, <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>, kept where the endings agree</Source>
            <Source of="When words come back"><Out href="https://github.com/open-spaced-repetition">FSRS-6</Out></Source>
            <Source of="Tafsir">Al-Mukhtasar in Interpreting the Noble Quran (English) by Tafsir Center for Quranic Studies, <Out href="https://qul.tarteel.ai/resources/tafsir/english-al-mukhtasar?tab=licence">full licence</Out>. Al-Mukhtaṣar 1.0.0, al-Muyassar 1.0.1 and as-Sirāj 1.0.1 from <Out href="https://quranenc.com">QuranEnc.com</Out>. Al-Jalālayn and Ibn Kathīr through <Out href="https://qul.tarteel.ai">QUL</Out></Source>
            <Source of="Hadith">Arabic, English and verdicts: <Out href="https://sunnah.com">sunnah.com</Out>. Al-Muwaṭṭaʾ: <Out href="https://ar.wikisource.org/wiki/الموطأ">Arabic Wikisource</Out>, <Out href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Out>, without the marks of its footnotes. Explanations: <Out href="https://hadeethenc.com">HadeethEnc.com</Out></Source>
            <Source of="Recitations">The reciters, through <Out href="https://everyayah.com">EveryAyah</Out> by <Out href="https://quran.foundation/">Quran Foundation</Out></Source>
            <Source of="Letters, first words">Al Qaida Al Nooraniya and Ahsanul Qawaid by <Out href="https://qamarapps.com/license">Qamar Apps</Out>, recited by Mufti Mohammed Ghiyas Mohiuddin, <Out href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Out>, cut into single sounds and made equally loud</Source>
            <Source of="Single words"><Out href="https://quranhive.com">QuranHive</Out> Word-by-Word Audio Dataset, © QuranHive, <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>, cut to the word and made equally loud. If one is wrong: qh@quranhive.com</Source>
            <Source of="Word timings"><Out href="https://github.com/cpfair/quran-align">quran-align</Out> by Colin Fair, <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out></Source>
            <Source of="Listening model"><Out href="https://huggingface.co/Hisnlabs/tajweed-v2">Hisnlabs tajweed-v2</Out>, Apache 2.0, weights rounded to 7 bits</Source>
            <Source of="Letter check">Made for Rattil, and taught with recitations from <Out href="https://huggingface.co/datasets/greentechapps/user_recited_verses_full">user_recited_verses_full</Out> by Greentech Apps, <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out>, <Out href="https://huggingface.co/datasets/obadx/muaalem-annotated-v3">muaalem-annotated-v3</Out>, MIT, and the <Out href="https://huggingface.co/datasets/RetaSy/quranic_audio_dataset">Quranic Audio Dataset</Out> by RetaSy, <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out></Source>
            <Source of="English listener"><Out href="https://github.com/k2-fsa/sherpa-onnx/releases/tag/kws-models">sherpa-onnx-kws-zipformer-gigaspeech-3.3M</Out> by the k2-fsa project, Apache 2.0, its three parts joined into one, with words from <Out href="http://wordlist.aspell.net">SCOWL</Out> by Kevin Atkinson</Source>
            <Source of="Runs with">{native ? <><Out href="https://github.com/robertknight/rten">RTen</Out> and <Out href="https://tauri.app">Tauri</Out>, MIT</> : <><Out href="https://onnxruntime.ai">ONNX Runtime</Out>, MIT</>}</Source>
            <Source of="Phonetic script"><Out href="https://github.com/obadx/quran-transcript">quran-transcript</Out>, MIT</Source>
            <Source of="Prayer times"><Out href="https://github.com/batoulapps/adhan-js">Adhan</Out>, MIT, and the tables of <Out href="https://github.com/ahmadshah2103/rattil/blob/main/research/prayer.md">each country</Out></Source>
            <Source of="Cities"><Out href="https://www.geonames.org">GeoNames</Out>, <Out href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Out></Source>
            <Source of="Letterforms">DigitalKhatt <Out href="https://github.com/DigitalKhatt/madinafont">New Madina</Out> and <Out href="https://github.com/DigitalKhatt/oldmadinafont">Old Madina</Out>, Scheherazade New by SIL, Amiri Quran by Khaled Hosny, Readex Pro by Thomas Jockin and Nadine Chahine, SIL Open Font License</Source>
            <Source of="Icons">Lucide, ISC</Source>
          </dl>
          <Notice name="Licences in full" from="./licences.txt" /></section>
        <section className="stack tight"><h2>Free software</h2>
          <p>© 2026 Ahmad Shah, <Out href="https://www.gnu.org/licenses/gpl-3.0.html">GNU GPL 3</Out>, without any warranty. <Out href="https://github.com/ahmadshah2103/rattil">Source on GitHub</Out>. <span onClick={press}>Version {version}, {__BUILT__}</span>.</p></section>
      </div>
    </Beside>
  );
}
