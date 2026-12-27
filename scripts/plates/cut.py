# Second step: the shapes of a line in the order they were drawn, cut into its words. How many shapes a word has, and of which kinds, is
# learned from its letters over the whole Quran.
import sys
from where import QURAN
from match import *
from scipy.sparse import coo_matrix,diags
TX={}
for p,rows in enumerate(O,1):
    for r in rows:
        for v,w,t in r.get('p',[]): TX[p,v,w]=t
DUAL=set('ئبتثجحخسشصضطظعغفقكلمنهيىـ'); NON=set('آأؤإاةدذرزوٱء')
def feats(t):
    L=[]; f=[]
    for ch in t:
        if ch in DUAL or ch in NON: L.append(ch)
        elif ch==' ' : L.append(' ')
        else: f.append(ch)
    for i,ch in enumerate(L):
        a=i>0 and L[i-1] in DUAL and ch!='ء'; b=ch in DUAL and i+1<len(L) and L[i+1] in (DUAL|NON) and L[i+1]!='ء'
        f.append(ch+str(int(a))+str(int(b)))
        if ch=='ل' and b and L[i+1] in 'اأإآ': f.append('lam-alif')
        if ch=='ل' and b and L[i+1]=='ل' and i+2<len(L) and L[i+2]=='ه': f.append('lillah')
    return f
def lines(r):
    n,st,asg=r[0],r[1],r[2]; by={}
    for i,s in asg: by.setdefault(st[s][0],[]).append((s,i))
    return by
EDGE=float(sys.argv[5]) if len(sys.argv)>5 else 1.
LAM=float(sys.argv[4]) if len(sys.argv)>4 else .5
NU=float(sys.argv[3]) if len(sys.argv)>3 else .15
KIND=int(sys.argv[2]) if len(sys.argv)>2 else 30
@njit(cache=True)
def kmeans(X,k,it,seed):
    np.random.seed(seed); n,d=X.shape; C=np.empty((k,d)); C[0]=X[np.random.randint(n)]; D=np.full(n,1e18)
    for c in range(1,k):
        tot=0.
        for i in range(n):
            s=0.
            for j in range(d): s+=(X[i,j]-C[c-1,j])**2
            if s<D[i]: D[i]=s
            tot+=D[i]
        r=np.random.random()*tot; a=0.
        for i in range(n):
            a+=D[i]
            if a>=r: C[c]=X[i]; break
    L=np.zeros(n,np.int32)
    for _ in range(it):
        S=np.zeros((k,d)); N=np.zeros(k)
        for i in range(n):
            b=1e18
            for c in range(k):
                s=0.
                for j in range(d): s+=(X[i,j]-C[c,j])**2
                if s<b: b=s; L[i]=c
            N[L[i]]+=1; S[L[i]]+=X[i]
        for c in range(k):
            if N[c]>0: C[c]=S[c]/N[c]
    return C,L
@njit
def cut(box,kind,pred,lo,hi,lam,mu,sp,free,eL,eR):
    N=len(kind); W=len(lo); k=pred.shape[1]; best=np.full((W+1,N+1),1e9); B=np.zeros((W+1,N+1),np.int32); best[0,0]=0; base=box[:,0].min()-1; big=((box[:,2]-box[:,0])>3.2)|((box[:,3]-box[:,1])>6)
    for w in range(W):
        for i in range(N):
            if best[w,i]>=1e9: continue
            bag=-pred[w].copy(); d=np.abs(bag).sum(); x0=1e9; x1=-1e9; cov=np.zeros(260,np.uint8); full=0; l0=1e9; r0=-1e9; eA=0.; eB=0.
            for j in range(i,min(N,i+70)):
                c=kind[j]; d+=abs(bag[c]+1)-abs(bag[c]); bag[c]+=1; x0=min(x0,box[j,0]); x1=max(x1,box[j,2])
                for z in range(max(0,int(box[j,0]-base)),min(259,int(box[j,2]-base))+1):
                    if not cov[z]: cov[z]=1; full+=1
                if big[j] and box[j,0]<l0: l0=box[j,0]; eA=eL[w,j]
                if big[j] and box[j,2]>r0: r0=box[j,2]; eB=eR[w,j]
                hole=max(0.,(int(x1-base)-int(x0-base)+1)-full-1.)
                v=best[w,i]+lam*d+mu*(abs(x0-lo[w])+abs(x1-hi[w]))+sp*max(0.,(x1-x0)-(hi[w]-lo[w])*1.2-2-free[w])+.8*hole+EDGE*(min(eA,3.5)+min(eB,3.5))+NU*min(9.,max((lo[w]-hi[w])+(x1-x0)-free[w],(hi[w]-lo[w])-(x1-x0),0.))
                if v<best[w+1,j+1]: best[w+1,j+1]=v; B[w+1,j+1]=i
    out=np.zeros(W+1,np.int32); out[W]=N; j=N
    for w in range(W,0,-1): j=B[w,j]; out[w-1]=j
    return out
ALONE='اأإآٱدذرزوؤةىء'
plain=lambda t:''.join(z for z in t if z.isalpha() and z!='ـ')
edge=lambda t,side: t[-1]+('0' if len(t)<2 or t[-2] in ALONE else '1') if side==0 else t[0]+('0' if t[0] in ALONE or len(t)<2 else '1')
MODEL={}
@njit
def lonely(X,S,k):
    o=np.zeros(len(X)); near=np.empty(k+1)
    for i in range(len(X)):
        near[:]=1e9
        for j in range(len(S)):
            d=(X[i,0]-S[j,0])**2+(X[i,1]-S[j,1])**2+(X[i,2]-S[j,2])**2
            if d<near[k]:
                z=k
                while z>0 and near[z-1]>d: near[z]=near[z-1]; z-=1
                near[z]=d
        o[i]=np.sqrt(near[k])
    return o
def learn(R):
    G=collections.defaultdict(list)
    for n,r in R.items():
        T=[s for s in P[n][0] if not s[7]]; g=collections.defaultdict(list)
        for i,s in r[2]: g[s].append(T[i])
        for s,v in g.items():
            if r[1][s][1]==-9: continue
            t=plain(TX.get((n,r[1][s][1],r[1][s][2]),''))
            if not t: continue
            yc=BASE+PT*(14-r[1][s][0]); b=[q for q in v if q[5]-q[3]>3.2 or q[6]-q[4]>6] or v
            for side in(0,1):
                q=min(b,key=lambda q:q[3]) if side==0 else max(b,key=lambda q:q[5]); G[side,edge(t,side)].append((np.log(min(q[5]-q[3],30)+1)*3,(q[4]-yc)/3,(q[6]-yc)/3))
    rg=np.random.default_rng(1); MODEL.clear()
    for k,v in G.items():
        if len(v)>=30: v=np.array(v); MODEL[k]=v[rg.choice(len(v),min(len(v),500),replace=False)]
def recut(a):
    r,pred,kinds,lam,mu=a; n,st,asg=r[0],r[1],r[2]; T=[s for s in P[n][0] if not s[7]]; lo0,hi0=place[n]; new=[]
    for l,q in lines(r).items():
        W=[i for i,s in enumerate(st) if s[0]==l]
        if st[W[0]][1]==-9 or len(q)<len(W): new+=[(i,s) for s,i in q]; continue
        idx=sorted((i for _,i in q),key=lambda i:T[i][3]+T[i][5]); b=np.array([T[i][3:7] for i in idx],float); kd=np.array([kinds[i] for i in idx],np.int32)
        tx=[plain(TX.get((n,st[w][1],st[w][2]),'')) for w in W]; free=np.array([22. if any(u=='ك' for u in t[:-1]) else 0. for t in tx])
        yc=BASE+PT*(14-l); F=[]
        for side in(0,1): F.append(np.stack([np.log(np.minimum(b[:,2]-b[:,0],30)+1)*3,(b[:,1]-yc)/3,(b[:,3]-yc)/3],1))
        ends=[]
        for side in(0,1):
            Z=np.zeros((len(W),len(idx)))
            for k,t in enumerate(tx):
                m=MODEL.get((side,edge(t,side))) if t else None
                if m is not None: Z[k]=lonely(F[side],m,max(2,int(len(m)*.012)))
            ends.append(Z)
        c=cut(b,kd,pred[W],lo0[W],hi0[W],lam,mu,.1,free,*ends)
        # the cut gives each word its place; which marks near the border are whose is told by the order of drawing as well
        L=np.zeros(len(W)); H=np.zeros(len(W)); wd=np.maximum(b[:,2]-b[:,0],np.where(b[:,3]-b[:,1]>6,4.,0.))
        for k in range(len(W)):
            v=np.arange(c[k],c[k+1]); g=v[wd[v]>3.2]; g=g if len(g) else v; L[k]=b[g,0].min(); H[k]=b[g,2].max()
        lab=np.zeros(len(idx),int)
        for k in range(len(W)): lab[c[k]:c[k+1]]=k
        o=np.argsort(idx); bb=b[o]; ln=wd[o]>3.2
        out=np.maximum(0,L[None]-bb[:,0:1])+np.maximum(0,bb[:,2:3]-H[None]); cx=(bb[:,0]+bb[:,2])/2
        C=out*np.where(ln,1.4,.7)[:,None]+.12*np.abs(cx[:,None]-(L+H)[None]/2)/np.maximum(H-L,8)[None]+(np.arange(len(W))[None]!=lab[o][:,None])*np.where(ln,2.5,.35)[:,None]
        f,_=path(C,np.arange(-1,len(W)-1),.45,.9)
        new+=[(idx[o[j]],W[f[j]]) for j in range(len(idx))]
    return (n,st,sorted(new))+tuple(r[3:7])
place=pickle.load(open(E+'place.pkl','rb'))
if __name__=='__main__':
    t0=time.time(); R=pickle.load(open(E+'match.pkl','rb')); ROUNDS2=int(sys.argv[1])
    # what each shape looks like: size, height over the line, area, how winding
    use=sorted({s[0] for L,_ in P.values() for s in L}); D=np.zeros((len(K),7))
    for i in use:
        c=np.array(K[i][1],float)/20; x,y=c[0::2],c[1::2]; ar=(x*np.roll(y,-1)-y*np.roll(x,-1)).sum()/2; D[i]=[x.max()-x.min(),y.max()-y.min(),np.sqrt(abs(ar)),np.hypot(np.diff(x),np.diff(y)).sum(),np.sign(ar),0,0]
    X=[];ref=[]
    for n,r in R.items():
        T=[s for s in P[n][0] if not s[7]]
        for i,s in r[2]:
            g=T[i]; yc=BASE+PT*(14-r[1][s][0]); d=D[g[0]]
            X.append([np.log(min(d[0],14)+.5)*2,np.log(d[1]+.5)*2,np.log(d[2]+.3)*2,np.log(d[3]+1)*1.5,d[4]*3,np.sign((g[4]+g[6])/2-yc+3)*.8 if d[0]<11 else 0.]); ref.append((n,i))
    X=np.array(X); C,L=kmeans(X,KIND,14,1); kinds={}
    for (n,i),k in zip(ref,L): kinds.setdefault(n,{})[i]=int(k)
    words=[(n,s,TX.get((n,st[1],st[2]),'\u06DE' if st[2]==-2 else '')) for n,r in R.items() for s,st in enumerate(r[1]) if st[1]!=-9]
    V={}; rows=[];cols=[]
    sg=json.load(open(QURAN))['prints']['1441']['signs']
    for a,(n,s,t) in enumerate(words):
        for f in feats(t): rows.append(a); cols.append(V.setdefault(f,len(V)))
    M=coo_matrix((np.ones(len(rows)),(rows,cols)),shape=(len(words),len(V))).tocsr(); print('words',len(words),'kinds of letters',len(V),round(time.time()-t0),'s')
    ix={(n,s):a for a,(n,s,_) in enumerate(words)}; H=(M.T@M).toarray()+.5*np.eye(len(V)); groups=collections.defaultdict(list)
    for a,(n,s,t) in enumerate(words): groups[t].append(a)
    for step in range(ROUNDS2+1):
        bag=np.zeros((len(words),KIND))
        for n,r in R.items():
            kn=kinds[n]
            for i,s in r[2]:
                a=ix.get((n,s));
                if a is not None: bag[a,kn[i]]+=1
        W=np.linalg.solve(H,M.T@bag); p=np.maximum(M@W,0)
        for _ in range(3):
            e=np.abs(p-bag).sum(1); w=1/np.maximum(e,1.); H2=(M.T@diags(w)@M).toarray()+.05*np.eye(len(V)); W=np.linalg.solve(H2,M.T@diags(w)@bag); p=np.maximum(M@W,0)
        for t,g in groups.items():                       # often seen words: what is usual for them
            if len(g)>=6: p[g]=np.median(bag[g],0)*.8+.2*p[g]
        e=np.abs(p-bag).sum(1); print('step',step,'difference a word: median',round(np.median(e),2),'90%',round(np.percentile(e,90),2),'99%',round(np.percentile(e,99),2),'mean',round(e.mean(),3),round(time.time()-t0),'s',flush=True)
        if step==ROUNDS2: break
        pr={}
        for n,r in R.items(): pr[n]=np.zeros((len(r[1]),KIND))
        for a,(n,s,_) in enumerate(words): pr[n][s]=p[a]
        learn(R)
        with cf.ProcessPoolExecutor(4) as ex: R={r[0]:r for r in ex.map(recut,[(r,pr[n],kinds[n],LAM,.06) for n,r in R.items()],chunksize=20)}
    # signs between two lines: they belong where they are missing, and to the word they were drawn with
    moved=0; pr={}
    for a,(n,s,_) in enumerate(words): pr[n,s]=(p[a],bag[a])
    for n,r in R.items():
        T=[s for s in P[n][0] if not s[7]]; at=dict(r[2]); g=collections.defaultdict(list)
        for i,s in at.items(): g[s].append(i)
        box={s:(min(T[i][3] for i in v),max(T[i][5] for i in v)) for s,v in g.items()}
        for i in sorted(at):
            s=at[i]; q=T[i];
            if r[1][s][1]==-9 or q[5]-q[3]>9: continue
            cy=(q[4]+q[6])/2; cx=(q[3]+q[5])/2; l=r[1][s][0]; off=cy-(BASE+PT*(14-l))-5
            if abs(off)<10: continue
            l2=l-1 if off>0 else l+1; best=None; k=kinds[n][i]
            for z,(x0,x1) in box.items():
                if r[1][z][0]!=l2 or r[1][z][1]==-9 or not x0-4<cx<x1+4: continue
                def gain(w,d):
                    u,b=pr[n,w]; return abs(u[k]-b[k])-abs(u[k]-b[k]-d)
                near=lambda w: sum(at.get(i+e)==w for e in(-2,-1,1,2))
                v=gain(z,1)+gain(s,-1)+.8*(near(z)-near(s))-.12*max(0,abs(off-(PT if off>0 else -PT))-abs(off))-.15*max(0,x0-cx,cx-x1)
                if best is None or v>best[0]: best=(v,z)
            if best and best[0]>.8: at[i]=best[1]; pr[n,s][1][k]-=1; pr[n,best[1]][1][k]+=1; moved+=1
        R[n]=(n,r[1],sorted(at.items()))+tuple(r[3:7])
    print('signs given to the other line',moved)
    pickle.dump(R,open(E+'match3.pkl','wb')); pickle.dump([(float(e[a]),n,s,t) for a,(n,s,t) in enumerate(words)],open(E+'diff.pkl','wb'))
