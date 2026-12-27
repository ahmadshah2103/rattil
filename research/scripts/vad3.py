import json,numpy as np,sys
sys.path.insert(0,"/work/native")
from vad import old,R
from collections import deque
def new(p=.02,drop=25,half=.4,up=6,win=None,smooth=10,least=10):
    def f(db):
        h=np.zeros(130); g=np.zeros(130); last=-1; q=np.zeros(len(db)); pw=10**(db/10); cs=np.concatenate([[0],np.cumsum(pw)]); H=deque(); G=deque(); n=m=0
        for i,d in enumerate(db):
            k=min(129,max(0,round(d+110))); h[k]+=1; n+=1; H.append(k)
            s=10*np.log10((cs[i+1]-cs[max(0,i+1-smooth)])/min(i+1,smooth)+1e-12); k=min(129,max(0,round(s+110))) if s>-85 and i>=smooth-1 else -1; G.append(k)
            if k>=0: g[k]+=1; m+=1
            if win and len(H)>win:
                h[H.popleft()]-=1; n-=1; k=G.popleft()
                if k>=0: g[k]-=1; m-=1
            hi=np.argmax(np.cumsum(h)>=.95*n)-110; lo=np.argmax(np.cumsum(g)>=max(1,p*m))-110 if m else hi
            if hi-lo>least and d>max(lo+up,min(lo+half*(hi-lo),hi-drop)) and d>-62: last=i
            q[i]=i-last if last>=0 else 0
        return q
    return f
def test(name,f,kind):
    rng=np.random.default_rng(2); s=f'{kind:26s} {name:22s}'
    for st in('studio','phone','student'):
        fq=[];late=[];never=0;n=0
        for j,r in enumerate([r for r in R if r['set']==st][::3]):
            db=np.array(r['db']); HI=np.quantile(db,.97); fl=max(-75,np.sort(db[db>-85])[:max(3,int(.03*len(db)))].mean()); x=np.concatenate([fl+rng.normal(0,1.5,60),db,fl+rng.normal(0,1.5,900)]); off=60
            add=lambda x,N:10*np.log10(10**(x/10)+10**((N+rng.normal(0,1.5,len(x)))/10))
            if kind.startswith('steady'): NF=HI-float(kind.split()[1]); x=add(x,NF)
            elif kind=='starts halfway': NF=max(fl+12,HI-22); mid=off+len(db)//2; x[mid:]=add(x[mid:],NF)
            elif kind=='dead start': NF=fl; x[:50]=-90; x[50:58]=np.linspace(-85,fl,8)
            else: NF=fl
            q=f(x); end=int(r['w'][-1][1]*100)+off; lim=max(HI-24,NF+9); L=np.array([x[max(0,i-15):i+1].min()>lim for i in range(len(x))]); bad=0
            for a,b in r['w']:
                z=(q*L)[int(a*100)+off+30:max(int(a*100)+off+31,min(int(b*100)+off-3,end))]; bad=max(bad,z.max() if len(z) else 0)
            fq.append(bad); ve=max([i for i in range(off,end) if x[i]>lim] or [end]); w=np.where(q[ve:]>70)[0]; n+=1
            if len(w): late.append(w[0]/100)
            else: never+=1
        fq=np.array(fq); s+=f' | {st}: false >.7s {100*np.mean(fq>70):4.1f}%, end after {np.median(late) if late else 0:.2f}/{np.quantile(late,.9) if late else 0:.2f}s, over 1.5 s or never {sum(t>1.5 for t in late)+never}/{n}'
    print(s,flush=True)
V={'old':old,'new':new(),'new 12 s':new(win=1200),'new 8 s':new(win=800)}
test(sys.argv[1],V[sys.argv[1]],sys.argv[2])
