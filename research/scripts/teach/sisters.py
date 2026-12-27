# sisters.py: is the teacher's lead on real mistakes a lead over this one model only, or also over other models taught the same way?
import sys,os; S='/work/'; sys.path[:0]=[S+'teach/work',S+'dec']; os.environ.setdefault('TH','2')
import io,contextlib
with contextlib.redirect_stdout(io.StringIO()): import marked as M
from marked import *
W=sorted({w for (w,_,_),_ in A['ours']}); ix={w:i for i,w in enumerate(W)}; rng=np.random.default_rng(3); N={}
for n in('c-0-2-long','c-0-1','c-16-1','b-0-1','d-0-1','e-0-1','e-0-2-long'): c=torch.load(S+f'dec/m/{n}.pt'); m=Decide(c['size']); m.load_state_dict(c['m']); N[n]=R.model(m)
for k in('vowel left out','bounce missing'):
    G={n:[(ix[w],y,v) for (w,q,y),v in s if q==k] for n,s in {'teacher':A['teacher'],**N}.items()}; who=np.array([g[0] for g in G['teacher']]); y=np.array([g[1] for g in G['teacher']]).astype(bool); V={n:np.array([g[2] for g in s]) for n,s in G.items()}; at=[np.flatnonzero(who==i) for i in range(len(W))]
    def f(v,yy): a,b=v[yy],np.sort(v[~yy]); u=(np.searchsorted(b,a,'left')+np.searchsorted(b,a,'right'))/2; return [100*u.mean()/len(b)]+[100*np.mean(a>b[::-1][int(q*len(b))]) for q in(.02,.05,.1)]
    DD=[np.concatenate([at[i] for i in rng.integers(0,len(W),len(W))]) for _ in range(1000)]; B={n:np.array([f(v[d],y[d]) for d in DD]) for n,v in V.items()}
    print('\n'+k,'| told apart, found at 2, 5, 10 % false; in brackets the lead of the teacher, 95 % range')
    for n,v in V.items(): q=np.quantile(B['teacher']-B[n],(.025,.975),0); print(f'{n:12s}',' | '.join(f'{x:.0f} ({a:+.0f} to {b:+.0f})' for x,a,b in zip(f(v,y),*q)))
