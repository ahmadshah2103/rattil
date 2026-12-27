import json,glob,re,collections
S='/work/allah/out/'; same={'koran':'quran','mohammed':'muhammad','mahomet':'muhammad','mohammad':'muhammad','muhammed':'muhammad','mohamed':'muhammad'}
N=set('allah prophet prophets muhammad quran pharaoh alms gabriel ishmael worshippers'.split()); n8=lambda t:[same.get(w,w) for w in re.sub(r"[^a-z' ]",' ',t.lower().replace('-',' ')).split()]
def wer(a,b):
    p=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        q=[i]
        for j,y in enumerate(b,1): q.append(min(p[j]+1,q[j-1]+1,p[j-1]+(x!=y)))
        p=q
    return p[-1]
for h in ('now','units','all'):
    for c in ('plain','list'):
        o=[]
        for d in ('allah','more','ctl'):
            R=[json.loads(l) for f in glob.glob(f'{S}h{h}-{d}-?.jsonl') for l in open(f) if l.strip()]
            if not R: continue
            e=n=al=at=k=kt=inv=0
            for r in R:
                a=n8(r['text']); b=n8(r['h'][c]); e+=wer(a,b); n+=len(a); A=collections.Counter(w for w in a if w in N); B=collections.Counter(w for w in b if w in N); al+=min(A['allah'],B['allah']); at+=A['allah']; k+=sum((A&B).values()); kt+=sum(A.values()); inv+=sum((B-A).values())
            o.append(f'{d}: {len(R)} rec, wrong {e/n:.2%}, Allah {al}/{at}, names {k}/{kt}, invented {inv}')
        print(f'{h:6s}{c:6s}',' | '.join(o))
