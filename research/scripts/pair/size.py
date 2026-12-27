# Does a larger decision model decide better? The same numbers of the two ears, three sizes. size.py <small|middle|large>
import sys,json,glob,collections,time,os; os.environ['OMP_NUM_THREADS']='1'; S='/work/'; sys.path.insert(0,S+'train/sk')
import numpy as np,warnings; warnings.filterwarnings('ignore')
from sklearn.neural_network import MLPClassifier; from sklearn.linear_model import LogisticRegression; from sklearn.preprocessing import StandardScaler
ld=lambda p:[json.loads(l) for f in sorted(glob.glob(S+p)) for l in open(f) if l.strip()]
who={'r'+str(c[0]):c[6] for c in json.load(open(S+'ml/reta/index.json'))}; W=sys.argv[1]; H={'small':(16,),'middle':(256,256),'large':(2430,2430)}[W]
A=[r for r in ld('ml/t7/reta-*.jsonl') if r['kind'] in('cons','vowel') and 'ts' in r]
us=lambda r: bool(r['o']) or r['nk'] not in('','bounce','long'); by=lambda r: r['by'] if us(r) else -60; til=lambda r: max(r['ts'], r['td'] if r['nk'] not in('','bounce','long') else -60)
SY=sorted({r['s'] for r in A}); OY=sorted({r['o'] for r in A}); TY=sorted({r['tv'] for r in A}); cl=lambda v:max(-15,min(20,v))
nb={(r['id'],r['w'],r['c'],r['k']):r for r in A if not r['m']}; near=collections.defaultdict(list)
for r in A:
    if not r['m']: near[r['id'],r['w']].append(r)
def feat(r):
    x=[cl(by(r)),cl(r['ts']),cl(r['td'] if us(r) else -60),cl(r['tl']),cl(til(r)),min(cl(by(r)),cl(til(r))),max(0,cl(by(r)))+max(0,cl(til(r))),r['kind']=='vowel',r['nk']=='']
    n=[q for q in near[r['id'],r['w']] if q['k']!=r['k']]; g=sorted((cl(by(q)) for q in n),reverse=True)[:2]+[-15]*2; h=sorted((cl(til(q)) for q in n),reverse=True)[:2]+[-15]*2
    return x+g[:2]+h[:2]+[r['s']==v for v in SY]+[r['o']==v for v in OY]+[r['tv']==v for v in TY]
X=np.array([feat(r) for r in A],np.float32); y=np.array([r['m'] for r in A]); lab=np.array([r['L'] for r in A]); kind=np.array([r['kind'] for r in A]); per=np.array([str(who[r['id']]) for r in A]); ids=np.array([r['id'] for r in A]); people=np.unique(per)
use=(lab=='correct'); auc=lambda a,b: float(np.mean([(b<x).mean()+.5*(b==x).mean() for x in a]))
def report(name,s):
    o=[]
    for k in('cons','vowel'):
        c=np.sort(s[use&(y==0)&(kind==k)])[::-1]; w=s[use&(y==1)&(kind==k)]; o.append(' '.join(f'{100*np.mean(w>c[int(q*len(c))]):.0f}' for q in(.0025,.005,.01)))
    d={}
    for i,l,v,m in zip(ids,lab,s,y):
        if not m: d[i]=max(d.get(i,-1e9),v); 
    L=dict(zip(ids,lab)); c=np.array([v for i,v in d.items() if L[i]=='correct']); w=np.array([v for i,v in d.items() if L[i]=='in_correct']); t=np.sort(c)[::-1]
    print(f'{name:28s} letters {o[0]} | vowels {o[1]} | judged by people {auc(w,c):.3f}, wrong ones found at 5 % {100*np.mean(w>t[int(.05*len(t))]):.0f}'); return auc(w,c)
if W=='small': report('rule by hand, sum of both',np.array([by(r)+til(r) if min(by(r),til(r))>-3 else min(by(r),til(r))-3 for r in A]))
P=[];t0=time.time()
for seed in range(2):
    z=dict(zip(np.random.default_rng(seed).permutation(people),[i%2 for i in range(len(people))])); f=np.array([z[p] for p in per]); s=np.zeros(len(A))
    for i in(0,1):
        tr=use&(f!=i); sc=StandardScaler().fit(X[tr]); rng=np.random.default_rng(1); a=np.nonzero(tr&(y==1))[0]; b=np.nonzero(tr&(y==0))[0]; ix=rng.permutation(np.concatenate([b,np.repeat(a,2)]))
        m=MLPClassifier(H,alpha=1e-3 if W=='small' else 1e-2,learning_rate_init=2e-3 if W!='large' else 3e-4,max_iter={'small':60,'middle':25,'large':4}[W],batch_size=128,random_state=seed).fit(sc.transform(X[ix]).astype(np.float32),y[ix]); q=m.predict_proba(sc.transform(X[f==i]).astype(np.float32))[:,1]; s[f==i]=np.log(np.clip(q,1e-12,1)/np.clip(1-q,1e-12,1))
    P.append(s)
n=sum(w.size for w in m.coefs_)+sum(w.size for w in m.intercepts_); print(W,n,'numbers,',round(n*4/1e6,2),'MB,',round(time.time()-t0),'s; taught with',int((use&(f!=1)&(y==1)).sum()),'planted mistakes')
for s in P: report('  '+W,s)
# taught with what people judged: one line of numbers for each recording
R=collections.defaultdict(list)
for r in A:
    if not r['m']: R[r['id']].append(r)
F={}
for r in ld('pipe/fd-?.jsonl'):
    if not r['m']: F.setdefault('r'+str(int(r['id'])),[]).append(r['s'])
I=[i for i in R if i in F]; top=lambda v,k:(sorted(v,reverse=True)+[-15]*k)[:k]; G=np.array([top([cl(by(r)) for r in R[i]],3)+top([cl(til(r)) for r in R[i]],3)+top([cl(v) for v in F[i]],3)+[len(R[i])] for i in I],np.float32); yy=np.array([R[i][0]['L']=='in_correct' for i in I]).astype(int); pp=np.array([str(who[i]) for i in I]); out=[]
for seed in range(4):
    z=dict(zip(np.random.default_rng(seed).permutation(np.unique(pp)),[i%5 for i in range(len(np.unique(pp)))])); f=np.array([z[p] for p in pp]); s=np.zeros(len(I))
    for i in range(5):
        tr=f!=i; sc=StandardScaler().fit(G[tr]); m=(LogisticRegression(C=.3) if W=='small' else MLPClassifier(H,alpha=.1,learning_rate_init=1e-3 if W=='middle' else 1e-4,max_iter=25 if W=='middle' else 12,batch_size=64,random_state=seed)).fit(sc.transform(G[tr]),yy[tr]); s[f==i]=m.predict_proba(sc.transform(G[f==i]))[:,1]
    out.append(auc(s[yy==1],s[yy==0]))
print(W,'taught with',len(I),'recordings judged by people, three ears:',np.round(out,3),'mean',round(float(np.mean(out)),3))
if W=='small':
    rk=lambda c:np.argsort(np.argsort(c)); print('  without teaching, sum of ranks of the three ears:',round(auc((rk(G[:,0])+rk(G[:,3])+rk(G[:,6]))[yy==1],(rk(G[:,0])+rk(G[:,3])+rk(G[:,6]))[yy==0]),3))
