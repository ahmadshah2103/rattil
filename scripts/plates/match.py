# First step: each shape goes to the word that stands where it stands.
from assign import *
import concurrent.futures as cf
ROUNDS=4; PT=26.72; BASE=82.0
def solve(n):
    T,a,st,_=page(n); left=92.0 if n%2==0 else 45.6; wide=245.0
    inside=(a[:,2]>left-3)&(a[:,0]<left+wide+3)&(a[:,1]>66)&(a[:,3]<486)
    bow=(a[:,2]-a[:,0]>25)&(a[:,3]-a[:,1]<1.5); inside&=~bow
    idx=np.where(inside)[0]; b=a[idx]; cx=(b[:,0]+b[:,2])/2; cy=(b[:,1]+b[:,3])/2; w=b[:,2]-b[:,0]
    lay={}
    for s in st: lay.setdefault(s[0],[]).append(s)
    states=[]
    for l in range(14,-1,-1): states+=sorted(lay.get(l,[]),key=lambda s:s[3])   # drawn from the bottom line up, and from left to right
    m=len(states); nxt=np.array([i-1 for i in range(m)]); yc=np.array([BASE+PT*(14-s[0]) for s in states])
    # the verse signs stand in both pages: between two of them our places are stretched to fit
    ros=sorted(P[n][1],key=lambda r:(round((r[1]+r[3])/2/PT-BASE/PT),r[0])); mine=sorted([q for q in A[n]['pieces'] if q['w']==-1],key=lambda q:(14-q['line'],q['left']))
    assert len(ros)==len(mine),(n,len(ros),len(mine))
    at={}
    for r,q in zip(ros,mine):
        assert abs((r[1]+r[3])/2-(BASE+PT*(14-q['line'])))<8,(n,r,q)
        at.setdefault(q['line'],[]).append((q['left']/A[n]['width'],r[0])); at[q['line']].append((q['right']/A[n]['width'],r[2]))
    def fit(l,x):
        c=sorted(at.get(l,[]))
        if n<3:                                       # each of their lines has a width of its own
            q=[u for u in A[n]['pieces'] if u['line']==l]; on=np.abs(cy-(BASE+PT*(14-l)))<6
            if not q or not on.any(): return left+wide*x
            u0,u1=min(u['left'] for u in q)/A[n]['width'],max(u['right'] for u in q)/A[n]['width']; v0,v1=b[on,0].min(),b[on,2].max()
            r=[z for z in P[n][1] if abs((z[1]+z[3])/2-(BASE+PT*(14-l)))<8]; v0=min([v0]+[z[0] for z in r]); v1=max([v1]+[z[2] for z in r])
            return v0+(x-u0)/(u1-u0)*(v1-v0)
        ends=[q for q in A[n]['pieces'] if q['line']==l]
        if ends and min(q['left'] for q in ends)/A[n]['width']<.02 : c=[(0,left)]+c
        if ends and max(q['right'] for q in ends)/A[n]['width']>.98: c=c+[(1,left+wide)]
        if len(c)<2: return left+wide*x
        c=[c[0]]+[v for u,v in zip(c,c[1:]) if v[0]>u[0]+1e-3]
        return float(np.interp(x,[u for u,_ in c],[v for _,v in c])) if c[0][0]<=x<=c[-1][0] else left+wide*x
    lo=np.array([fit(s[0],s[3]) for s in states]); hi=np.array([fit(s[0],s[4]) for s in states])
    big=w>5; place=(lo.copy(),hi.copy())
    for r in range(ROUNDS):
        # how far a shape sticks out of the place of a word, and how far it is from its line
        out=np.maximum(0,lo[None]-b[:,0:1])+np.maximum(0,b[:,2:3]-hi[None]); near=np.abs(cx[:,None]-(lo+hi)[None]/2)/np.maximum(hi-lo,8)[None]
        dy=np.abs(cy[:,None]-yc[None]-5); C=out*(1.0 if r else .5)+near*.6+np.maximum(0,dy-10.5)*.7+np.maximum(0,dy-13.4)*4
        o,tot=path(C,nxt,.3,2.5)
        for s in range(m):
            q=o==s
            if q.any():
                if states[s][1]==-9: continue
                k=q&big if (q&big).any() else q; lo[s]=b[k,0].min()+.2; hi[s]=b[k,2].max()-.2
    left_out=C[np.arange(len(o)),o]
    return n,[states[i] for i in range(m)],[(int(i),int(s)) for i,s in zip(idx,o)],left_out.tolist(),int((~inside).sum()),lo.tolist(),hi.tolist(),place
if __name__=='__main__':
    t=time.time()
    with cf.ProcessPoolExecutor(4) as ex: R={r[0]:r for r in ex.map(solve,range(1,605),chunksize=20)}
    pickle.dump({n:r[7] for n,r in R.items()},open(E+'place.pkl','wb')); pickle.dump({n:r[:7] for n,r in R.items()},open(E+'match.pkl','wb')); print(round(time.time()-t),'s')
    empty=[(n,st) for n,r in R.items() for i,st in enumerate(r[1]) if not any(s==i for _,s in r[2])]; print('words without a shape',len(empty),empty[:8])
    c=np.concatenate([r[3] for r in R.values()]); print('cost',np.percentile(c,[50,90,99,99.9,100]).round(1),'above 6:',int((c>6).sum()))
