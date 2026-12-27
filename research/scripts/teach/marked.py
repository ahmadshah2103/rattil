# marked.py: real mistakes of 384 people in surah al-Ikhlas, marked sound by sound; and whether the teacher leans towards what should have been said
import sys,os,json,numpy as np; S='/work/'; sys.path[:0]=[S+'teach/work',S+'dec']; os.environ.setdefault('TH','4'); sys.argv=sys.argv[:1]
import compare as T,real as R; from model import *
rows=[json.loads(l) for l in open(D+'f/4.jsonl')]; K=[]; o=0
for r in rows: # as in real.py, which leaves out what cannot be aligned
    q=R.Q[o:o+r['T']]; o+=r['T']
    if align(q,R.PH[r['v']]) is not None: K.append(f"{r['who']}-{r['v']}-{r['ok']}")
assert len(K)==len(R.JOB)
E=T.allof('ikh',{k:j[1] for k,j in zip(K,R.JOB)}); n=sum((k,'a') in E for k in K); print(n,'of',len(K),'recordings')
keep=[i for i,k in enumerate(K) if (k,'a') in E]; K=[K[i] for i in keep]; R.JOB[:]=[R.JOB[i] for i in keep]
def sc(h):
    out=[]
    for k,j in zip(K,R.JOB):
        e=E[k,h][1]
        for name,p,y in j[4]: s=j[1][p]; out.append(((j[0],name,y),float(np.clip((e[p,43] if name!='other vowel' else max(e[p,v] for v in(32,33,34) if v!=s))-e[p,s],-99,99))))
    return out
c=torch.load(D+'m/c-0-2-long.pt'); m=Decide(c['size']); m.load_state_dict(c['m']); A={'ours':R.ours(),'decision 2.6 MB':R.model(m)}
for h,name in zip('abc',('teacher','its vowel head','its mistake head')): A[name]=sc(h)
for n,s in A.items(): R.show(n[:12],R.ev(s))
print('\nhow often the sound that should have been said wins, although people marked that it was not said | and where it was said')
for n,s in A.items(): print(f'{n:18s}',' | '.join(f"{k}: {100*np.mean([v<0 for (w,q,y),v in s if q==k and y]):.0f} % and {100*np.mean([v<0 for (w,q,y),v in s if q==k and not y]):.0f} %" for k in('bounce missing','vowel left out','other vowel')))
print('\nagainst the decision model, people drawn again and again: difference in telling apart, and in what is found while 5 % of right ones are doubted')
rng=np.random.default_rng(1); W=sorted({w for (w,_,_),_ in A['ours']}); ix={w:i for i,w in enumerate(W)}
for k in('bounce missing','vowel left out','other vowel'):
    G={n:[(ix[w],y,v) for (w,q,y),v in s if q==k] for n,s in A.items()}; who=np.array([g[0] for g in G['ours']]); y=np.array([g[1] for g in G['ours']]).astype(bool); V={n:np.array([g[2] for g in s]) for n,s in G.items()}
    assert all(np.array_equal(who,[g[0] for g in s]) for s in G.values())
    at=[np.flatnonzero(who==i) for i in range(len(W))]
    def m(v,yy):
        a,b=v[yy],np.sort(v[~yy]); u=(np.searchsorted(b,a,'left')+np.searchsorted(b,a,'right'))/2; return u.mean()/len(b),100*np.mean(a>b[::-1][int(.05*len(b))])
    D=[np.concatenate([at[i] for i in rng.integers(0,len(W),len(W))]) for _ in range(500)]; B={n:np.array([m(v[d],y[d]) for d in D]) for n,v in V.items()}
    for n,v in V.items(): d=B[n]-B['decision 2.6 MB']; q=np.quantile(d,(.025,.975),0); f=m(v,y); print(f"{k:15s} {n:18s} {f[0]:.3f} ({q[0,0]:+.3f} to {q[1,0]:+.3f}) | {f[1]:.0f} % ({q[0,1]:+.0f} to {q[1,1]:+.0f})")
