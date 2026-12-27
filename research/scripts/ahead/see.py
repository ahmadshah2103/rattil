# What was shown of a hold while it lasted, against what it was in the end; by what follows it.  see.py <runs…>
import json,glob,sys,collections
pat={(v[0],v[1]) for v in json.load(open('pattern.json'))}
for n in sys.argv[1:]:
    R=[json.loads(l) for f in glob.glob(f'out/{n}-*.jsonl') for l in open(f)]; T=collections.defaultdict(list); bad=[]; print('==',n,len(R),'recordings, fit below .45:',sum(r['fit']<.45 for r in R),'| verdicts',dict(collections.Counter(h['verdict'] for r in R for h in r['holds'] if h['st']=='ok')))
    for r in R:
        if r['fit']<.45: continue
        H=[h for h in r['holds'] if h['st']=='ok' and h['t0']>=0]
        for i,h in enumerate(H):
            nx=H[i+1] if i+1<len(H) else None; gap=nx['t0']-h['t1'] if nx else 9
            k=('N' if h['rule'] not in('tabii','arid','muttasil','munfasil','lazim','lin','badal','iwad','silah','leen') else 'M')+(' then a short sound, then a hold' if gap<.45 else ' then others')
            L=h['live']; over=(L['openMax']-h['counts']) if L else None
            # how much later than its beginning the hold is shown, and whether it was shown at all while it lasted
            off=1.0 # the recording begins a second into the sound
            T[k].append((over,L is not None and L['openMax']>0,h['verdict'],r['name'],h['rule'],h['counts']))
    for k,v in sorted(T.items()):
        o=sorted(x[0] for x in v if x[0] is not None); big=sum(x>1 for x in o)
        print(f"{k:36} {len(v):4} | shown too long by more than 1 count {big*100//len(v):3}% | by more than 2 {sum(x>2 for x in o)*100//len(v):3}% | never seen going on {sum(not x[1] for x in v)*100//len(v):3}% | not ok {sum(x[2]!='ok' for x in v)*100//len(v)}%")
