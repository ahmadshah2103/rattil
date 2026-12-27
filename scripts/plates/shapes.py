# Every different shape once, and where each stands on the pages.
import pickle,time,collections
from where import WORK as E
t=time.time()
Q=20; RAW=[]; D={}; P={}; other=[]
for a in (1,303):
    R=pickle.load(open(f'{E}raw{a}.pkl','rb'))
    for n,ob in R.items():
        ros=[]; L=[]
        for d,k,f,p in ob:
            if f and f[0]=='scn' and p and p[0][1]:
                xs=[v for _,c in p for v in c[0::2]]; ys=[v for _,c in p for v in c[1::2]]
                b=(min(xs),min(ys),max(xs),max(ys)); w,h=b[2]-b[0],b[3]-b[1]
                if 9<w<16 and 12<h<20: ros.append(b)
        for d,k,f,p in ob:
            if not(f and f[0]=='k' and f[-1]==1.0): continue
            for op,c in p:
                if not c: continue
                x0,x1,y0,y1=min(c[0::2]),max(c[0::2]),min(c[1::2]),max(c[1::2])
                if y1>500 or y0<60: continue
                x,y=c[0],c[1]; key=(op,tuple(round((v-(x if i%2==0 else y))*Q) for i,v in enumerate(c)))
                if key not in D: RAW.append([v-(x if i%2==0 else y) for i,v in enumerate(c)])
                L.append((D.setdefault(key,len(D)),x,y,x0,y0,x1,y1,any(b[0]<=x0 and x1<=b[2] and b[1]<=y0 and y1<=b[3] for b in ros)))
        P[n]=(L,ros)
    del R
pickle.dump((list(D),P),open(E+'all.pkl','wb')); pickle.dump(RAW,open(E+'rawshapes.pkl','wb')); assert len(RAW)==len(D)
K=list(D); print('shapes',sum(len(L) for L,_ in P.values()),'different',len(K),'points',sum(len(c)//2 for _,c in K),'| rosettes',sum(len(r) for _,r in P.values()),round(time.time()-t),'s')
ops=collections.Counter(''.join(sorted(set(o))) for o,_ in K); print(ops.most_common(6))
