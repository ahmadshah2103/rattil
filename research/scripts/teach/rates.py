# rates.py: the real mistakes again at several false alarm rates, and what the teacher adds to what the app has already
import sys,os; S='/work/'; sys.path[:0]=[S+'teach/work',S+'dec']; os.environ.setdefault('TH','3')
import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): import marked as M
import numpy as np
A=M.A; W=sorted({w for (w,_,_),_ in A['ours']}); ix={w:i for i,w in enumerate(W)}; rng=np.random.default_rng(2); rk=lambda a:np.argsort(np.argsort(a)).astype(float); Q=(.01,.02,.05,.1,.2); T='teacher'; O='ours'; C='decision 2.6 MB'
for k in('bounce missing','vowel left out'):
    G={n:[(ix[w],y,v) for (w,q,y),v in s if q==k] for n,s in A.items()}; who=np.array([g[0] for g in G[O]]); y=np.array([g[1] for g in G[O]]).astype(bool); V={n:np.array([g[2] for g in s]) for n,s in G.items() if n in(O,C,T)}
    V['ours + decision']=rk(V[O])+rk(V[C]); V['ours + teacher']=rk(V[O])+rk(V[T]); V['ours + decision + teacher']=V['ours + decision']+rk(V[T])
    at=[np.flatnonzero(who==i) for i in range(len(W))]
    def m(v,yy): a,b=v[yy],np.sort(v[~yy]); u=(np.searchsorted(b,a,'left')+np.searchsorted(b,a,'right'))/2; return [u.mean()/len(b)*100]+[100*np.mean(a>b[::-1][int(q*len(b))]) for q in Q]
    D=[np.concatenate([at[i] for i in rng.integers(0,len(W),len(W))]) for _ in range(400)]; B={n:np.array([m(v[d],y[d]) for d in D]) for n,v in V.items()}
    print('\n'+k,'| told apart, then found at',' '.join(f'{100*q:.0f} %' for q in Q))
    for n,v in V.items():
        ref='ours + decision' if '+' in n else C; d=np.quantile(B[n]-B[ref],(.025,.975),0); print(f'{n:26s}',' | '.join(f'{x:.0f} ({a:+.0f} to {b:+.0f})' for x,a,b in zip(m(v,y),*d)),'against',ref)
