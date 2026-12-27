# How high each line really stands. On the pages of the print the lines are not all equally far apart: over a page that adds up to a third
# of a letter's height. In the app they are, because boxes lie under the words. So the height of every line is found, from the flat
# parts of its strokes, most of which lie on the base line. The verse signs help, which stand at about the same height over it.
from match import *
R=pickle.load(open(E+'match3.pkl','rb')); Z=pickle.load(open(E+'smooth.pkl','rb')); STEP=.1; H=200; LIM=60; SIGN=2.4
U=np.linspace(0,1,7)[None,:,None]; F={}
def flat(i):
    """At which heights over its first point a shape has flat strokes, and how long they are."""
    if i not in F:
        S=Z[i][0]
        if not len(S): return np.zeros(0),np.zeros(0)
        a,b,c,d=(S[:,k:k+1] for k in range(4)); q=(1-U)**3*a+3*(1-U)**2*U*b+3*(1-U)*U**2*c+U**3*d
        dx,dy=(np.abs(np.diff(q[...,k],axis=1)) for k in(0,1)); m=(q[:,1:,1]+q[:,:-1,1])/2; k=dy<.12*dx; F[i]=m[k],dx[k]
    return F[i]
def over(n,l,y): return (y-356.2)*1.251+PT*l if n<3 else y-(BASE+PT*(14-l))
keys=[];M=[];sign={}
for n in range(1,605):
    T=[s for s in P[n][0] if not s[7]]; by=collections.defaultdict(list); k=1.251 if n<3 else 1.
    for i,s in R[n][2]:
        if R[n][1][s][1]!=-9: by[R[n][1][s][0]].append(T[i])
    for l in sorted(by):
        h=np.zeros(H)
        for s in by[l]: y,w=flat(s[0]); b=((over(n,l,s[2])+y*k+10)/STEP).astype(int); ok=(b>=0)&(b<H); np.add.at(h,b[ok],w[ok]*k)
        keys.append((n,l)); M.append(h)
    if n>2:
        for z in P[n][1]:
            c=(z[1]+z[3])/2; l=min(by,key=lambda l:abs(over(n,l,c)-SIGN)); sign.setdefault((n,l),[]).append(over(n,l,c)-SIGN)
g=np.exp(-.5*(np.arange(-9,10)/3)**2); M=np.array([np.convolve(h,g/g.sum(),'same') for h in M]); M/=np.linalg.norm(M,axis=1)[:,None]
S=np.arange(-LIM,LIM+1)*STEP; at=np.zeros(len(M),int); pages=collections.defaultdict(list)
for k,(n,l) in enumerate(keys): pages[n].append(k)
for turn in range(5):
    t=np.mean([np.roll(m,-s) for m,s in zip(M,at)],0); t-=t.mean(); C=np.array([M@np.roll(t,s) for s in range(-LIM,LIM+1)]).T
    if turn:
        for k,key in enumerate(keys):
            if key in sign: C[k]-=.08*np.minimum(np.abs(S-np.median(sign[key])),3)
        for ks in pages.values():   # lines that follow each other do not jump, unless their strokes say so clearly
            D=.09*np.abs(S[:,None]-S[None]); v=C[ks[0]]; back=[]
            for k in ks[1:]: w=v[None]-D; b=w.argmax(1); back.append(b); v=w[np.arange(len(S)),b]+C[k]
            b=int(v.argmax()); at[ks[-1]]=b-LIM
            for k,w in zip(ks[-2::-1],back[::-1]): b=int(w[b]); at[k]=b-LIM
    else: at=C.argmax(1)-LIM
    at-=int(np.median(at))
L={k:float(a)*STEP for k,a in zip(keys,at)}
for n in range(1,605):   # a basmala stands as high as the line under it
    for l in range(15): L.setdefault((n,l),next((L[n,m] for m in(l+1,l-1,l+2,l-2,l+3,l-3,*range(15)) if (n,m) in L)))
pickle.dump(L,open(E+'level.pkl','wb')); off=[s-L[k] for k,v in sign.items() for s in v]
print('lines',len(keys),'moved by',np.percentile(at*STEP,[0,5,50,95,100]).round(1),'| signs from their place',np.percentile(off,[0,1,5,50,95,99,100]).round(2))
