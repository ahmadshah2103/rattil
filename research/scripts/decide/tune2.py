# tune.py <model> <people with marked mistakes: 12, 48, 192> <fold 0/1> [seed]: goes on teaching with real mistakes, tests on the people of the other half
import sys,os,time; S='/work/'; sys.path.insert(0,S+'dec'); A=sys.argv; sys.argv=[A[0]]
from real import *; import real
p,np_,fold=A[1],int(A[2]),int(A[3]); seed=int(A[4]) if len(A)>4 else 0; torch.set_num_threads(int(os.environ.get('TH','4'))); torch.manual_seed(seed); rng=np.random.default_rng(seed); n=os.path.basename(p)[:-3]
W=sorted({j[0] for j in JOB},key=int); f=dict(zip(np.random.default_rng(5).permutation(W),[i%2 for i in range(len(W))])); mine=[w for w in np.random.default_rng(6).permutation(W) if f[w]!=fold][:np_]; mine=set(mine)
TR=[]; TV=(18,13); TE=(21,27)  # taught with verses 1 and 2 only, tested on 3 and 4
for w,ids,q,g,L in JOB:
    if w not in mine or len(ids) not in TV: continue
    y=np.array(ids)
    for name,k,m in L:
        if m: y[k]=NONE if name!='other vowel' else 32
    TR.append((*g,y))
test=[j for j in JOB if f[j[0]]==fold and len(j[1]) in TE]; real.JOB=test
P=[r for r in json.load(open(D+'pack.json')) if r['set']=='train']; HH=[np.memmap(D+f'f/{i}.h',np.int8,'r').reshape(-1,192) for i in range(4)]; QQ=[np.memmap(D+f'f/{i}.l',np.uint8,'r').reshape(-1,43) for i in range(4)]
def other(k):
    z=[]
    for i in rng.integers(len(P),size=k):
        r=P[i]
        if len(r['ids'])>70: continue
        at=align(QQ[r['p']][r['o']:r['o']+r['T']],r['ids'])
        if at is not None: z.append((*gather(HH[r['p']][r['o']:r['o']+r['T']],at),np.array(r['ids'])))
    return z
c=torch.load(p); m=Decide(c['size']); m.load_state_dict(c['m']); 
show('ours',ev(ours()))
if os.environ.get('SHOW'): show(n+' before',ev(model(m)))
lr={'a':2e-3,'b':1e-3,'c':3e-4,'d':2e-4,'e':1.5e-4}[c['size']]; opt=torch.optim.AdamW(m.parameters(),lr,weight_decay=.05); steps=int(os.environ.get('STEPS','120')); m.train(); t0=time.time()
for i in range(steps):
    for g in opt.param_groups: g['lr']=lr*min(1,(i+1)/10)*(1-i/steps)
    z=[TR[k] for k in rng.integers(len(TR),size=48)]+other(40); x,g,k=batch(z); y=np.full(x.shape[:2],-1); [y.__setitem__((a,slice(0,len(b[2]))),b[2]) for a,b in enumerate(z)]; y=torch.from_numpy(y)
    with torch.autocast('cpu',torch.bfloat16): w=m(x,g,k,None,.1)
    a=y>=0; l=F.cross_entropy(w[a].float(),y[a]); opt.zero_grad(set_to_none=True); l.backward(); nn.utils.clip_grad_norm_(m.parameters(),1.); opt.step()
o=ev(model(m)); show(f'{n} {np_} people',o); json.dump({'model':n,'size':c['size'],'people':np_,'fold':fold,'seed':seed,'marks':sum(m for j in JOB if j[0] in mine for _,_,m in j[4]),'r':o},open(D+f'r2/{n}-{np_}-{fold}-{seed}.json','w')); print(round(time.time()-t0),'s')
if os.environ.get('SAVE'): torch.save({**c,'m':m.state_dict()},D+f'mt/{n}-{np_}-{fold}.pt')
