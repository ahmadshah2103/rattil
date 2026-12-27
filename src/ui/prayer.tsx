import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, LocateFixed, MapPin, Minus, Navigation2, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { Seg } from './bits.tsx';
import { ToSettings } from './mic.tsx';
import { Sheet } from './sheet.tsx';
import { useNow } from './now.ts';
import { asrOf, clock, dayAt, due, mustAsk, NAMES, qibla, tableOf, tablesAt, timesFor, towards } from '../lib/prayer.ts';
import { astray } from '../lib/prayer/north.ts';
import { whereAmI, type Lost } from '../lib/prayer/here.ts';
import { citiesIn, deviceZone, findPlaces, loadPlaces, nearest, zoneHere, type Place } from '../lib/prayer/places.ts';
import { inBrowser } from '../lib/mic.ts';
import { save, useSettings, type City } from '../lib/store.ts';

const countries = new Intl.DisplayNames('en', { type: 'region', style: 'short' });
/** What stands behind the name of a city: the region and the country. Jerusalem stands for itself. */
const within = (p: Place) => (p.name === 'Jerusalem' ? '' : [p.region, countries.of(p.cc)].filter(Boolean).join(', '));

/** The place for the prayer times: where the device is, or any city of the world. */
export function PlaceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettings(), [ready, setReady] = useState<boolean | null>(null), [q, setQ] = useState(''), [asked, setAsked] = useState<City | null>(null);
  const [looking, setLooking] = useState(false), [lost, setLost] = useState<Lost | null>(null), [went, setWent] = useState(false);
  useEffect(() => {
    if (!open) return;
    setAsked(null); setQ(''); setLost(null);
    void loadPlaces().then(() => setReady(true), () => setReady(false));
  }, [open]);
  const found = useMemo(() => (!ready ? [] : q.trim() ? findPlaces(q, 40, deviceZone()) : citiesIn(deviceZone(), 8)), [ready, q]);
  // The table of another country does not go along, and neither do the minutes of another mosque.
  const done = (city: City, table = s.city?.cc === city.cc ? s.table : '') => { save({ city, table, tune: s.city?.name === city.name && s.city?.cc === city.cc ? s.tune : {} }); onClose(); };
  const take = (c: City) => (mustAsk(c) ? setAsked(c) : done(c));
  const here = async () => {
    setLost(null); setLooking(true);
    const at = await whereAmI(), p = typeof at === 'string' ? null : await loadPlaces().then(() => nearest(at.lat, at.lon, deviceZone()), () => null);
    setLooking(false);
    if (typeof at === 'string') setLost(at);
    else take({ name: p?.name ?? 'Where I am', ...at, tz: new Intl.DateTimeFormat().resolvedOptions().timeZone, cc: p?.cc });
  };
  // Back from the settings of the system: it may be allowed now.
  useEffect(() => {
    if (!went) return;
    const f = () => { setWent(false); void here(); };
    addEventListener('focus', f, { once: true });
    return () => removeEventListener('focus', f);
  }, [went]); // eslint-disable-line
  if (asked) return (
    <Sheet open={open} onClose={onClose} label="Whose times?">
      <div className="list">{[tablesAt(asked).usual, ...tablesAt(asked).here].map((m, i) => <button className="item" key={m.id} onClick={() => done(asked, i ? m.id : '')}>{m.by}</button>)}</div>
    </Sheet>
  );
  return (
    <Sheet open={open} onClose={onClose} label="Place">
      <div className="stack tight">
        <button className="btn" onClick={() => void here()} disabled={looking} style={{ justifySelf: 'start' }}><LocateFixed />{looking ? 'Looking…' : 'Use my location'}</button>
        {lost && <div className="note" role="alert"><MapPin /><span>{lost === 'unknown' ? 'Your location was not found.' : lost === 'system' ? 'Your location is blocked.' : `Your location is blocked. Allow it ${inBrowser()}.`}</span>{lost === 'system' && <ToSettings what="location" onOpen={() => setWent(true)} />}</div>}
      </div>
      <label className="search"><span className="sr">Search cities</span><Search /><input className="field" type="search" placeholder="City" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="list">{found.map((p) => (
        <button className="item city" key={`${p.name} ${p.lat} ${p.lon}`} onClick={() => take({ name: p.name, lat: p.lat, lon: p.lon, cc: p.cc, tz: zoneHere(p.tz) })}><span className="grow">{p.name}</span><span className="small muted">{within(p)}</span></button>
      ))}</div>
      {ready && q.trim() && !found.length && <p className="muted">Not found. Choose the nearest city.</p>}
      {ready === false && <p className="muted">The cities could not be loaded.</p>}
    </Sheet>
  );
}

/** Whose times these are, when asr begins, and minutes to be right with a mosque. */
export function TimesBy() {
  const s = useSettings(), now = useNow(), c = s.city;
  if (!c) return null;
  const { usual, here, world } = tablesAt(c), m = tableOf(c, s.table), day = dayAt(c, now), own = asrOf(m, c, day), country = c.cc ? countries.of(c.cc) : undefined;
  const move = (id: keyof typeof s.tune, by: number) => { const v = (s.tune[id] ?? 0) + by, { [id]: _, ...rest } = s.tune; if (Math.abs(v) <= 30) save({ tune: v ? { ...rest, [id]: v } : rest }); };
  return (
    <>
      <div className="set">
        <div><h3>Times by</h3>{m.sure === 'guess' && <p className="small muted">No official times found{country ? ` for ${country}` : ''}. Compare with your mosque.</p>}</div>
        <div className="stack tight whose">
          <select className="field" value={m === usual || m.id === usual.id ? '' : m.id} aria-label="Times by" onChange={(e) => save({ table: e.target.value })}>
            <optgroup label={country ?? 'Usual'}><option value="">{usual.by}</option>{here.map((x) => <option key={x.id} value={x.id}>{x.by}</option>)}</optgroup>
            <optgroup label="Elsewhere">{world.map((x) => <option key={x.id} value={x.id}>{x.by}</option>)}</optgroup>
          </select>
          {m.page && <a className="small muted to-page" href={m.page} target="_blank" rel="noopener">{new URL(m.page).hostname.replace(/^www\./, '')}<ArrowUpRight /></a>}
        </div>
      </div>
      <div className="set"><h3>Asr</h3><Seg label="Asr" value={s.asr || own} onChange={(asr) => save({ asr: asr === own ? '' : asr })} options={[{ id: 'standard', name: 'Standard' }, { id: 'hanafi', name: 'Ḥanafī' }]} /></div>
      <details className="more" open={Object.keys(s.tune).length > 0 || undefined}>
        <summary>Match your mosque<ChevronDown /></summary>
        <div className="tune num">{timesFor(c, day, s).map((t) => {
          const by = s.tune[t.id] ?? 0;
          return <div key={t.id} role="group" aria-label={t.name}><span className="grow">{NAMES[t.id]}{by !== 0 && <span className="small muted"> {by > 0 ? '+' : '−'}{Math.abs(by)} min</span>}</span><button className="btn icon quiet" aria-label="A minute earlier" onClick={() => move(t.id, -1)}><Minus /></button><output>{clock(t.at, c)}</output><button className="btn icon quiet" aria-label="A minute later" onClick={() => move(t.id, 1)}><Plus /></button></div>;
        })}</div>
      </details>
    </>
  );
}

const left = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };

/** One line with the next prayer, for the top of a small screen. */
export function NextPrayer() {
  const s = useSettings(), now = useNow(), next = s.city && due(s.city, now, s).next;
  return next ? <button className="only-s small muted place" onClick={() => document.getElementById('prayer')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}><MapPin />{next.name} in {left(next.at.getTime() - now.getTime())}</button> : null;
}

export function Prayer() {
  const s = useSettings(), [open, setOpen] = useState<'place' | 'by' | null>(null), now = useNow(), c = s.city, minute = Math.floor(now.getTime() / 60000);
  const { times, next } = useMemo(() => (c ? due(c, now, s) : { times: [], next: null }), [c, minute, s.table, s.asr, s.tune]), m = c && tableOf(c, s.table); // eslint-disable-line
  // A place from an earlier version comes without its country, and without that it is not known whose times are usual there.
  useEffect(() => { if (c && !c.cc) void loadPlaces().then(() => { const p = nearest(c.lat, c.lon, c.tz ?? deviceZone()); save({ city: { ...c, cc: p.cc, name: c.name === 'Where I am' ? p.name : c.name } }); }, () => { /* the next time */ }); }, [c]);
  return (
    <section className="card stack" id="prayer">
      {c && m && next ? <>
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div><h2>{next.name} in {left(next.at.getTime() - now.getTime())}</h2><button className="small muted place" onClick={() => setOpen('place')}><MapPin />{c.name}</button></div>
          <Compass c={c} />
        </div>
        <div className="times num">{times.map((t) => <div key={t.id} className={t.id === next.id && t.at.getTime() === next.at.getTime() ? 'on' : t.id === 'sunrise' ? 'faint' : undefined}><span>{t.name}</span><span>{clock(t.at, c)}</span></div>)}</div>
        <button className="small muted place" onClick={() => setOpen('by')}><SlidersHorizontal />{m.by}{m.sure === 'guess' && !s.table && '. Compare with your mosque.'}</button>
      </> : <>
        <h2>Prayer times</h2>
        <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setOpen('place')}><MapPin />Choose a place</button>
      </>}
      <PlaceSheet open={open === 'place'} onClose={() => setOpen(null)} />
      <Sheet open={open === 'by'} onClose={() => setOpen(null)} label="Prayer times"><TimesBy /></Sheet>
    </section>
  );
}

type Orient = DeviceOrientationEvent & { webkitCompassHeading?: number };
/** Points to the Qibla from north, and turns with the phone when it has a compass. */
function Compass({ c }: { c: City }) {
  const at = qibla(c), off = astray(c.lat, c.lon), [head, setHead] = useState<number | null>(null), [live, setLive] = useState(false), last = useRef(0);
  useEffect(() => {
    if (!live) return;
    const f = (e: Event) => {
      const o = e as Orient, h = o.webkitCompassHeading ?? (o.absolute && o.alpha !== null ? 360 - o.alpha : null);
      if (h !== null) setHead(h + off + (screen.orientation?.angle ?? 0)); // from where the needle of a compass points to north, and to the top of a screen that was turned
    };
    addEventListener('deviceorientationabsolute', f); addEventListener('deviceorientation', f);
    return () => { removeEventListener('deviceorientationabsolute', f); removeEventListener('deviceorientation', f); };
  }, [live, off]);
  const start = async () => {
    const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    try { if (D.requestPermission && (await D.requestPermission()) !== 'granted') return; } catch { return; }
    setLive(true);
  };
  // Past north it goes on turning instead of all the way back.
  const turn = last.current += ((((at - (head ?? 0) - last.current) % 360) + 540) % 360) - 180, facing = head !== null && Math.abs(turn - 360 * Math.round(turn / 360)) < 6;
  return (
    <button className={`qibla${facing ? ' facing' : ''}`} onClick={() => void start()} aria-label={`Qibla ${Math.round(at)}° from north, ${towards(at)}`}>
      <span className="dial" style={{ transform: `rotate(${turn}deg)` }}><Navigation2 /></span>
      <span className="small num">Qibla {Math.round(at)}°</span>
    </button>
  );
}
