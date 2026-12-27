import { useState } from 'react';
import { ArrowRight, Ellipsis, Plus } from 'lucide-react';
import { Back, Bar } from '../ui/bar.tsx';
import { KhatmahForm, nameOfK, Ribbon, Standing, toKhatmah } from '../ui/khatmah.tsx';
import { Sheet } from '../ui/sheet.tsx';
import { go } from '../lib/nav.ts';
import { khatmahOf, useKhatmahs } from '../lib/khatmah.ts';

/** All khatmahs: each goes on where its bookmark is. */
export function Khatmahs() {
  const list = useKhatmahs(), [fresh, setFresh] = useState(false), [edit, setEdit] = useState(0), k = khatmahOf(edit), on = list.filter((x) => !x.done), over = list.filter((x) => x.done);
  return (
    <div className="page">
      <Bar back={<Back to="#/mushaf/index" />} title="Khatmah">{list.length > 0 && <button className="btn" onClick={() => setFresh(true)}><Plus />New</button>}</Bar>
      {!list.length && <div className="empty"><Ribbon /><p>Read the whole Quran, at your own pace</p><button className="btn main" onClick={() => setFresh(true)}>Begin a khatmah</button></div>}
      <div className="stack">
        {on.map((x) => (
          <section key={x.id} className="card stack khatmah">
            <div className="row between"><h2>{nameOfK(x)}</h2><button className="btn icon quiet" onClick={() => setEdit(x.id)} aria-label={`Name and goal of ${nameOfK(x)}`}><Ellipsis /></button></div>
            <Standing k={x} />
            <a className="btn main" href={toKhatmah(x.id)}>Read on<ArrowRight /></a>
          </section>
        ))}
      </div>
      {over.length > 0 && <section style={{ marginTop: 34 }}><h2 style={{ marginBottom: 10 }}>Finished</h2><div className="list">{over.map((x) => <button key={x.id} className="item" onClick={() => setEdit(x.id)}><Ribbon /><span className="grow">{nameOfK(x)}</span><span className="small muted num">{new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(x.done)}</span></button>)}</div></section>}
      <Sheet open={fresh} onClose={() => setFresh(false)} label="New khatmah"><KhatmahForm key={list.length} onDone={(id) => { setFresh(false); go(toKhatmah(id)); }} /></Sheet>
      <Sheet open={!!k} onClose={() => setEdit(0)} label={k ? nameOfK(k) : ''} of={edit}>{k && <KhatmahForm key={k.id} k={k} onDone={() => setEdit(0)} />}</Sheet>
    </div>
  );
}
