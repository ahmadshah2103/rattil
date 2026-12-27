# What stands around the text, in the same form as a page with its rows: the names of the surahs in their banners, the head of each page,
# the juz, and the numbers of the pages.
import pickle,json,collections,gzip
import numpy as np
from smooth import part
from where import WORK as E,OUT,QURAN
G=20; Q=json.load(open(QURAN))
H_={}; N={}; F=collections.defaultdict(list)
for a in (1,303):
    R=pickle.load(open(f'{E}raw{a}.pkl','rb'))
    for n,ob in R.items():
        top=[];foot=[]
        for d,k,f,p in ob:
            for op,c in p:
                if not c: continue
                b=(min(c[0::2]),min(c[1::2]),max(c[0::2]),max(c[1::2]))
                if f and f[0]=='k' and f[-1]==1.0:
                    if b[1]>495: top.append((op,c,b))
                    elif b[3]<62: foot.append((op,c,b))
                else:
                    w,h=b[2]-b[0],b[3]-b[1]
                    if not(9<w<16 and 12<h<20): F[n].append((f,op,c,b))
        H_[n]=top; N[n]=foot
    del R
left={};right={}
for n in range(3,605):
    L=sorted(H_[n],key=lambda s:s[2][0]); e=L[0][2][2]
    for i,s in enumerate(L[1:],1):
        if s[2][0]-e>30: break
        e=max(e,s[2][2])
    left[n]=L[:i]; right[n]=L[i:]
box=lambda L:(min(s[2][0] for s in L),min(s[2][1] for s in L),max(s[2][2] for s in L),max(s[2][3] for s in L)); wide=lambda L:box(L)[2]-box(L)[0]
starts=[0]
for s in Q['surahs']: starts.append(starts[-1]+s['ayahs'])
sur=lambda v:next(i for i in range(114) if v<starts[i+1])
first=Q['prints']['1441']['page']; of=[sur(v) for v in first]
rows=[[],[],[],[]]; where=[]
# names: the black shapes inside the white field of each banner, from the middle of it
band=[]
for n in range(1,605):
    for f,op,c,b in F.get(n,[]):
        if len(op) in(101,78,79) and b[2]-b[0]>75 and b[3]-b[1]<34: band.append((n,-b[1],b))
band=[t for t in band if not(t[0]<3 and t[2][1]<250)]; band.sort(key=lambda t:(t[0],t[1])); band=[t for i,t in enumerate(band) if not i or (t[0],round(t[1]))!=(band[i-1][0],round(band[i-1][1]))]; print('banners',len(band)); assert len(band)==114
for i,t in enumerate(band): assert first[t[0]-1]<=starts[i] and (t[0]==604 or starts[i]<first[t[0]] or starts[i]==first[t[0]]),(i,t)
K,P=pickle.load(open(E+'all.pkl','rb')); RAW=pickle.load(open(E+'rawshapes.pkl','rb'))
hole=[]
R1=pickle.load(open(E+'raw1.pkl','rb'));
def shapes(n):
    global R1
    if n>302 and n not in R1: R1=pickle.load(open(E+'raw303.pkl','rb'))
    return [(op,c,(min(c[0::2]),min(c[1::2]),max(c[0::2]),max(c[1::2]))) for d,k,f,p in R1[n] if f and f[0]=='k' and f[-1]==1.0 for op,c in p if c]
last=None; S=None
for n,_,b in band:
    if n!=last: S=shapes(n); last=n
    cx,cy=(b[0]+b[2])/2,(b[1]+b[3])/2; L=[s for s in S if b[0]-2<=s[2][0] and s[2][2]<=b[2]+2 and b[1]-3<=s[2][1] and s[2][3]<=b[3]+3]; k=1.251 if n<3 else 1.
    rows[0].append((L,cx,cy,k)); hole.append((round(b[2]-b[0],1),round(b[3]-b[1],1)))
print('names',len(rows[0]),'shapes',sum(len(r[0]) for r in rows[0]),collections.Counter(hole).most_common(4))
begin={t[0] for t in band}; usual={}
# heads and juz: one for as long as it stays the same
var=[]
for n in range(1,605):
    if n<3: rows[1].append(([],0,0,1)); rows[3].append(([],0,0,1)); continue
    if n in begin: m=n
    else:
        m=usual.setdefault(of[n-1],n); assert abs(wide(left[m])-wide(left[n]))<1.2,(m,n)
    var.append(m); b=box(left[m]); rows[1].append((left[m],b[0],502.9,1)); b=box(N[n]); rows[3].append((N[n],(b[0]+b[2])/2,33.2,1))
print('heads',len(set(var)))
js=[3]+[22+20*i for i in range(28)]+[582]
for m in js: rows[2].append((right[m],box(right[m])[2],502.9,1))
def varint(a):
    o=bytearray()
    for v in a:
        v=int(v); v=(v<<1)^(v>>63)
        while v>127: o.append(v&127|128); v>>=7
        o.append(v)
    return bytes(o)
seen={}; todo=[]; W=[1000,4]; X=[];Y=[]
for r in rows:
    W.append(len(r)+1)
    for L,ox,oy,k in r:
        W.append(len(L))
        for op,c,b in L:
            i=seen.get(id(c))
            if i is None: i=seen[id(c)]=len(seen)+1; x,y=c[0],c[1]; todo.append((op,[(v-(x if j%2==0 else y))*k for j,v in enumerate(c)]))
            W.append(i); X.append(round((c[0]-ox)*k*G)); Y.append(round((c[1]-oy)*k*G))
    W.append(0)
Z=part(todo); C=[]
for Sg,l in Z:
    A=[];B=[]
    if len(Sg):
        q=np.round(Sg*G).astype(int); p=q[0,0]; A.append(p[0]);B.append(p[1])
        for k in range(len(q)):
            for a in ([q[k,3]] if l[k] else [q[k,1],q[k,2],q[k,3]]): A.append(a[0]-p[0]);B.append(a[1]-p[1]);p=a
    C.append((l,A,B))
bits=np.packbits(np.concatenate([x[0] for x in C])).tobytes()
parts=[varint([len(x[0]) for x in C]),bits,varint([v for x in C for v in x[1]]),varint([v for x in C for v in x[2]]),varint(W),varint(np.diff(X,prepend=0)),varint(np.diff(Y,prepend=0))]
b=varint([len(C)]+[len(p) for p in parts])+b''.join(parts); z=gzip.compress(b,9,mtime=0); open(OUT+'around.bin','wb').write(z); print('shapes',len(C),'KB',round(len(z)/1024))
