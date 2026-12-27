# Writes the letters of the print into small files: five pages in each, every different outline once.
from match import *
import gzip,os
from where import OUT
G=20; PER=5; os.makedirs(OUT,exist_ok=True)
R=pickle.load(open(E+'match3.pkl','rb')); Z=pickle.load(open(E+'smooth.pkl','rb')); L=pickle.load(open(E+'level.pkl','rb')); SIGN=2.4 # the middle of a verse sign, over the base line
def var(a):
    o=bytearray()
    for v in a:
        v=int(v); v=(v<<1)^(v>>63)
        while v>127: o.append(v&127|128); v>>=7
        o.append(v)
    return bytes(o)
# The line over the words of a prostration is a plain rectangle on most pages.
RECT=collections.defaultdict(list)
for n,o in pickle.load(open(E+'rects.pkl','rb')).items():
    l=92.0 if n%2==0 else 45.6
    for d,k,f,p,q in o:
        x0,x1=sorted((p[0],q[0])); y0,y1=sorted((p[1],q[1]))
        if f[0]=='k' and x0>l-3 and x1<l+248 and 70<y0 and y1<475:
            c=[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]; Z.append((np.array([[(a[0]-x0,a[1]-y0)]*2+[(b[0]-x0,b[1]-y0)]*2 for a,b in zip(c,c[1:])]),np.ones(3,np.uint8)))
            RECT[n].append((len(Z)-1,x0,y0,x0,y0,x1,y1,False))
code={}
def shape(i):
    if i in code: return code[i]
    S,l=Z[i]; X=[];Y=[]
    if len(S):
        q=np.round(S*G).astype(int); p=q[0,0]
        X.append(p[0]);Y.append(p[1])
        for k in range(len(q)):
            for a in ([q[k,3]] if l[k] else [q[k,1],q[k,2],q[k,3]]): X.append(a[0]-p[0]); Y.append(a[1]-p[1]); p=a
    code[i]=(l,X,Y); return code[i]
lost=collections.Counter(); size=0; used=0; lostat=[]
def rowsof(n):
    """What stands on each line of a page: its words in the order of reading, with the shapes of each."""
    global used,lostat
    r=R[n]; allp=P[n][0]; T=[s for s in allp if not s[7]]; f=1.251 if n<3 else 1.; left=92.0 if n%2==0 else 45.6
    # from the measure of the page to that of its text: from the left edge, and down from the middle of the line
    def at(s,l):
        if n<3: x=(s[1]-191.3)*f+122.5; y=(s[2]-356.2)*f+PT*l
        else: x=s[1]-left; y=s[2]-(BASE+PT*(14-l))
        return (s[0],round(x*G),round((y-L[n,l])*G))
    g=collections.defaultdict(list);
    for i,s in r[2]: g[s].append(T[i])
    got={i for i,_ in r[2]}; ros=sorted(P[n][1],key=lambda q:(round((q[1]+q[3])/2/PT-BASE/PT),q[0])); mine=sorted([q for q in A[n]['pieces'] if q['w']==-1],key=lambda q:(14-q['line'],q['left']))
    num={(q['v']):z for z,q in zip(ros,mine)}; dig=[s for s in allp if s[7]]; bows=collections.defaultdict(list); title=collections.defaultdict(list)
    for s in RECT[n]: bows[round(14-((s[4]+s[6])/2-14-BASE)/PT)].append(s)
    for i,s in enumerate(T):
        if i in got: used+=1; continue
        w,h=s[5]-s[3],s[6]-s[4]; cy=(s[4]+s[6])/2
        if w>25 and h<1.5: bows[round(14-(cy-14-BASE)/PT)].append(s); used+=1
        elif n<3 and cy>486: title[0].append(s); used+=1
        else: lost['margin' if s[5]<left-1 or s[3]>left+246 else 'inside']+=1; lostat+=[(n,[round(v) for v in s[3:7]])] if not(s[5]<left-1 or s[3]>left+246) else []
    out=[]; idx={}
    for k,s in enumerate(r[1]): idx.setdefault((s[0],s[1],s[2]),[]).append(k)
    for l,row in enumerate(O[n-1]):
        ps=[]
        if row.get('is') in('name','basmala'):
            v=g[idx[l,-9,row['is']][0]]+title.get(l,[]); ps.append((0,[at(s,l) for s in v] if row['is']=='basmala' else []))   # the names have a frame of our own, with letters in it
        else:
            q=sorted([u for u in A[n]['pieces'] if u['line']==l],key=lambda u:-u['right'])
            for u in q:
                if u['w']==-1:
                    z=num[u['v']]; d=[s for s in dig if z[0]-1<=(s[3]+s[5])/2<=z[2]+1 and z[1]-1<=(s[4]+s[6])/2<=z[3]+1]; used+=len(d)
                    cx=(z[0]+z[2])/2-left; cy=(z[1]+z[3])/2-(BASE+PT*(14-l)); up=round((SIGN+L[n,l]-cy)*G)   # by hand they were set a little higher or lower
                    ps.append((1,[(-1,round(cx*G),round(SIGN*G))]+[(i,x,y+up) for i,x,y in (at(s,l) for s in d)]))
                else: ps.append((0,[at(s,l) for s in g[idx[l,u['v'],u['w']].pop()]]))
        ps.append((2,[at(s,l) for s in bows.pop(l,[])])); out.append(ps)
    assert not bows,(n,bows)
    return f,out
for a in range(1,605,PER):
    seen={}; S=[]; body=[];
    for n in range(a,min(605,a+PER)):
        f,rows=rowsof(n); W=[round(f*1000),len(rows)]
        for l,ps in enumerate(rows):
            W.append(len(ps))
            for kind,sh in ps:
                W.append(len(sh));
                for i,x,y in sh: W.append(0 if i<0 else seen.setdefault(i,len(seen)+1)); S.append((x,y))
        body.append(W)
    c=[shape(i) for i in seen]; ln=[len(x[0]) for x in c]; bits=np.packbits(np.concatenate([x[0] for x in c])).tobytes()
    parts=[var(ln),bits,var([v for x in c for v in x[1]]),var([v for x in c for v in x[2]]),var([v for W in body for v in W]),var(np.diff([s[0] for s in S],prepend=0)),var(np.diff([s[1] for s in S],prepend=0))]
    b=var([len(ln)]+[len(p) for p in parts])+b''.join(parts); z=gzip.compress(b,9,mtime=0); open(f'{OUT}{(a-1)//PER:03d}.bin','wb').write(z); size+=len(z)
print('rectangles',sum(map(len,RECT.values()))); print('files',len(os.listdir(OUT)),'size',round(size/1e6,2),'MB; shapes drawn',used,'of',sum(len(P[n][0]) for n in P),'left out',dict(lost),lostat[:10])
