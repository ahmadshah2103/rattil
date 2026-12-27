import json,glob,sys,statistics as st
pre=sys.argv[1] if len(sys.argv)>1 else 'out'
for s in ('pro','reta'):
    rows=[json.loads(l) for f in sorted(glob.glob(f'{pre}-{s}-*.jsonl')) for l in open(f) if l.strip()]
    if not rows: continue
    r=[x for x in rows if x['kind']=='right']; n=sum(x['n'] for x in r); sl=[(x['id'],y) for x in r for y in x['slips']]
    print(f"{s}: {len(r)} recordings, {n} words, {sum(x['secs'] for x in r)/60:.1f} min, js {st.mean(x['js'] for x in r):.1f} ms | false alarms {len(sl)} = 1 in {n/max(1,len(sl)):.0f} words, in {len(set(i for i,_ in sl))} recordings",{k:sum(y['kind']==k for _,y in sl) for k in ('skipped','other','letter')})
    sh=[y for x in r for y in x.get('shown',[])]; ok=[y for y in sh if y]
    if ok: a=sorted(y[0] for y in ok); b=sorted(y[1] for y in ok); print(f"  shown {len(ok)}/{len(sh)}, after the word begins: median {a[len(a)//2]:.2f} s, 90% {a[int(.9*len(a))]:.2f}; after it ends: median {b[len(b)//2]:.2f}, 90% {b[int(.9*len(b))]:.2f}; before it was said {sum(y<-.3 for y in a)}")
    for i,y in sl[:int(sys.argv[2]) if len(sys.argv)>2 else 12]: print('   ',i,y)
    for k in ('skipped','other','added','letter','verse'):
        q=[x for x in rows if x['kind']==k]
        if not q: continue
        h=[x for x in q if x['hit']]; d=sorted(x['delay'] for x in h if x['delay'] is not None and x['delay']==x['delay'])
        print(f"  {k}: {len(h)}/{len(q)} = {100*len(h)/len(q):.0f}% noticed, at the exact word {100*sum(x['exact'] for x in h)/max(1,len(h)):.0f}%, delay median {st.median(d) if d else 0:.2f} s, 90% {d[int(.9*len(d))] if d else 0:.2f} s | elsewhere {sum(len(x['others']) for x in q)}")
