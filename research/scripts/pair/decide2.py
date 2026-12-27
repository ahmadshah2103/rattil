# A very small decision model on top of the two ears: from their numbers about a word to one probability that it was recited otherwise.
# It is taught with half of the people and tested on the other half, both ways, for several splits. The rule made by hand is tested on the same words.
import sys,json,glob,collections; S='/work/'; sys.path.insert(0,S+'train/pk')
import numpy as np,torch; torch.set_num_threads(1); torch.manual_seed(0)
R=[json.loads(l) for f in sorted(glob.glob(S+'pipe/l2-reta-?.jsonl')) for l in open(f) if l.strip()]
ST=[json.loads(l) for f in sorted(glob.glob(S+'pipe/s2-studio-?.jsonl')) for l in open(f) if l.strip()]
who={c[0]:c[6] for c in json.load(open(S+'ml/reta/index.json'))}; K=('letter','vowel','other')
CL='ءبتثجحخدذرزسشصضطظعغفقكلمنهوي'; c1=lambda v:float(np.clip(v,-15,20))
IDS=1.
def feats(p,ears=2):
    x=[];n=len(p['e'])
    for i,(c,k,o,osub,ts,tv,td,s) in enumerate(p['e']):
        last=c==p['last'] and k=='v'; os_=o if osub!='' else -15; od=o if osub=='' and not last else -15; ts2=ts; td2=-15 if last else td
        x.append([c1(os_),c1(od),c1(ts2),c1(td2),min(c1(max(os_,od)),c1(max(ts2,td2))),max(0,c1(max(os_,od)))+max(0,c1(max(ts2,td2))),float(k!='v')*IDS,float(k=='n')*IDS,float(last)*IDS]+[float(s==z)*IDS for z in CL])
    X=np.array(x,np.float32) if x else np.zeros((1,9+len(CL)),np.float32)
    g=np.array([p['f'],p['o'],p['t'],n/8,p['now']-p['end'],p['over']],np.float32); X[:,:6]/=5
    if ears==1: X[:,2:6]=0; g[2]=0
    return X,g
def hand(p):
    x=[(o if not(c==p['last'] and k=='v' and osub=='') else -60,max(ts,-60 if c==p['last'] and k=='v' else td)) for c,k,o,osub,ts,tv,td,s in p['e']]; b=-60
    for i,(o,t) in enumerate(x):
        T=max(y[1] for y in x[max(0,i-1):i+2]); b=max(b,o+T if min(o,T)>0 else -60)
    return b
def words(rs,person):
    for r in rs:
        for p in r['pairs']:
            if r['kind']=='right': yield p,0,'right',person(r)
            elif r['kind'] in K and p['w']==r['p']: yield p,1,r['kind'],person(r),r['id']+r['kind']
            elif r['kind'] in K and abs(p['w']-r['p'])>2: yield p,0,'rest',person(r)
D=list(words(R,lambda r:who[int(r['id'].split()[1])])); E=list(words(ST,lambda r:r['id'].split('_')[0])); tot={k:sum(r['kind']==k for r in R) for k in K}; totE={k:sum(r['kind']==k for r in ST) for k in K}
print('phone',collections.Counter(d[2] for d in D),'studio',collections.Counter(d[2] for d in E))
def pack(D,ears):
    F=[feats(d[0],ears) for d in D]; m=max(len(x) for x,_ in F); X=np.zeros((len(F),m,F[0][0].shape[1]),np.float32); M=np.zeros((len(F),m),bool)
    for i,(x,_) in enumerate(F): X[i,:len(x)]=x; M[i,:len(x)]=True
    return torch.tensor(X),torch.tensor(M),torch.tensor(np.array([g for _,g in F]))
class Net(torch.nn.Module):
    def __init__(s,d,g,h=16):
        super().__init__(); s.a=torch.nn.Linear(d*3,h); s.b=torch.nn.Linear(h,h); s.c=torch.nn.Linear(h*2+g,h); s.d=torch.nn.Linear(h,1)
    def forward(s,X,M,g):
        p=torch.nn.functional.pad(X,(0,0,1,1)); Z=torch.cat([p[:,:-2],X,p[:,2:]],-1); h=torch.relu(s.b(torch.relu(s.a(Z)))); h=h*M[...,None]
        return s.d(torch.relu(s.c(torch.cat([h.max(1).values,h.sum(1)/M.sum(1,keepdim=True).clamp(min=1),g/5],-1))))[:,0]
def teach(P,y,w,idx):
    n=Net(P[0].shape[2],P[2].shape[1]); o=torch.optim.AdamW(n.parameters(),lr=4e-3,weight_decay=.05); i=torch.tensor(idx)
    for e in range(160):
        z=n(P[0][i],P[1][i],P[2][i]); l=(torch.nn.functional.binary_cross_entropy_with_logits(z,y[i],reduction='none')*w[i]).mean(); o.zero_grad(); l.backward(); o.step()
    return n
people=sorted({d[3] for d in D},key=str); y=torch.tensor([float(d[1]) for d in D]); w=torch.tensor([{'right':1.,'rest':.3}.get(d[2],1.5) for d in D]); kinds=np.array([d[2] for d in D]); kE=np.array([d[2] for d in E]); H=np.array([hand(d[0]) for d in D]); HE=np.array([hand(d[0]) for d in E])
def hits(D,m,kk,k): return len({D[j][4] for j in np.nonzero(m&(kk==k))[0]})
def rep(name,sc,sE):
    for q in(5,10,20):
        o=[]
        for s in sc: b=np.sort(s[kinds=='right'])[::-1][q]; o.append([hits(D,s>b,kinds,k)/tot[k] for k in K])
        o=np.mean(o,0); print(f"{name:33s} {q:2d} false in 1365 | "+' | '.join(f'{k} {100*v:.0f}%' for k,v in zip(K,o)),end='')
        if sE is not None:
            o=[];f=[]
            for s,(sp) in zip(sE,sc): b=np.sort(sp[kinds=='right'])[::-1][q]; f.append(sum((s>b)&(kE=='right'))); o.append([hits(E,s>b,kE,k)/totE[k] for k in K])
            print(f' || studio: {np.mean(f):.1f} false, '+' '.join(f'{k} {100*v:.0f}%' for k,v in zip(K,np.mean(o,0))),end='')
        print()

def hand1(p): return max([o if not(c==p['last'] and k=='v' and osub=='') else -60 for c,k,o,osub,ts,tv,td,z in p['e']] or [-60])
def run(name,ears,ids,leave):
    global IDS
    IDS=ids; P=pack(D,ears);PE=pack(E,ears);sc=[];sE=[]
    for seed in range(3):
        z=dict(zip(np.random.default_rng(seed).permutation(np.array(people,dtype=object)),[i%2 for i in range(len(people))])); s=np.zeros(len(D)); e=np.zeros(len(E))
        for i in(0,1):
            te=[j for j,d in enumerate(D) if z[d[3]]==i]; n=teach(P,y,w,[j for j,d in enumerate(D) if z[d[3]]!=i and d[2] not in leave])
            with torch.no_grad(): s[te]=n(P[0][te],P[1][te],P[2][te]).numpy(); e+=n(*PE).numpy()/2
        sc.append(s);sE.append(e)
    rep(name,sc,sE)
W=sys.argv[1]
if W=='a': rep('rule by hand, ours alone',[np.array([hand1(d[0]) for d in D])],[np.array([hand1(d[0]) for d in E])]); rep('rule by hand, both',[H],[HE])
if W=='b': run('ours, blind to the place',1,0.,())
if W=='c': run('ours, blind, no vowels taught',1,0.,('vowel',)); run('ours, blind, no letters taught',1,0.,('letter',))
if W=='d': run('both, blind to the place',2,0.,()); 
if W=='e': run('both, blind, no vowels taught',2,0.,('vowel',)); run('both, blind, no letters taught',2,0.,('letter',))
if W=='f': run('ours, blind, only other words',1,0.,('letter','vowel')); run('both, blind, only other words',2,0.,('letter','vowel'))
