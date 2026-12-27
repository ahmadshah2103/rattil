# train.py <size a-e> <hours of sound, 0 = all> <seed> <most minutes> [threads]: a decision model of one size on one amount of data
import sys,time,json,os,queue,threading; S='/work/'; sys.path.insert(0,S+'dec')
from model import *
size,hours,seed,cap=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]); torch.set_num_threads(int(sys.argv[5]) if len(sys.argv)>5 else 4); torch.manual_seed(seed); name=f'{size}-{hours:g}-{seed}'
R=json.load(open(D+'pack.json')); H=[np.memmap(D+f'f/{p}.h',np.int8,'r').reshape(-1,192) for p in range(4)]; Q=[np.memmap(D+f'f/{p}.l',np.uint8,'r').reshape(-1,43) for p in range(4)]
T=[r for r in R if r['set']=='train']; o=np.random.default_rng(7).permutation(len(T)); val=[T[i] for i in o[:900]]; T=[T[i] for i in o[900:]]
if hours:
    # the same mix of sources, nested: less data is a part of more data
    s=0;k=0
    while k<len(T) and s<hours*180000: s+=T[k]['T'];k+=1
    T=T[:k]
tok=sum(len(r['ids']) for r in T); CONS=np.arange(1,29); VOW=np.array([32,33,34])
def make(r,rng):
    ids=list(r['ids']); y=list(ids); q=Q[r['p']][r['o']:r['o']+r['T']]; h=H[r['p']][r['o']:r['o']+r['T']]
    if rng.random()<.7:
        # the text it is aligned with has mistakes too, as if something else or nothing had been said; the model is not told
        for k in sorted(rng.choice(len(ids),max(1,int(len(ids)*.08)),replace=False),reverse=True):
            s=ids[k]; pool=VOW if s in VOW else CONS
            if rng.random()<.6: v=int(rng.choice(pool)); 
            else: v=int(rng.choice(pool)); ids.insert(k,v); y.insert(k,NONE); continue
            if v!=s: ids[k]=v
    at=align(q,ids)
    if at is None: return None
    return (*gather(h,at),np.array(y))
def batches(L,rng,n=int(os.environ.get("BATCH","6000")),shuffle=True):
    # recordings of similar length together, about 6000 places (with the empty ones) in each step
    ln=np.array([len(r['ids']) for r in L]); o=np.argsort(ln+(rng.random(len(L))*12 if shuffle else 0)); B=[];b=[]
    for i in o:
        if b and (max(ln[i],ln[b[0]])*1.1)*(len(b)+1)>n: B.append(b);b=[]
        b.append(i)
    B.append(b)
    if shuffle: rng.shuffle(B)
    return B
VG=np.random.default_rng(1); V=[]
for b in batches(val,VG,shuffle=False):
    z=[m for m in(make(val[i],VG) for i in b) if m]; V.append((*batch(z),z))
def lab(z,N): y=np.full((len(z),N),-1); [y.__setitem__((i,slice(0,len(m[2]))),m[2]) for i,m in enumerate(z)]; return torch.from_numpy(y)
def check(m):
    m.eval(); l=c=n=0
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
        for x,g,k,z in V: y=lab(z,x.shape[1]); w=m(x,g,k).float(); a=y>=0; l+=F.cross_entropy(w[a],y[a],reduction='sum').item(); c+=(w[a].argmax(-1)==y[a]).sum().item(); n+=int(a.sum())
    m.train(); return l/n,1-c/n
m=Decide(size); os.environ.get('FROM') and m.load_state_dict(torch.load(D+'m/'+os.environ['FROM']+'.pt')['m']); par=sum(p.numel() for p in m.parameters()); lr={'a':4e-3,'b':2.5e-3,'c':1.2e-3,'d':8e-4,'e':6e-4}[size]; opt=torch.optim.AdamW(m.parameters(),lr,betas=(.9,.98),weight_decay=.05); drop=.15 if size in'cde' else .05
drop=float(os.environ.get("DROP",drop)); lr*=float(os.environ.get("LR","1")); name+=os.environ.get("TAG","")
PX=float(os.environ.get("PASSES","1"))
spe=len(batches(T,np.random.default_rng(0))); passes={'a':14,'b':12,'c':8,'d':6,'e':5}[size]*(1 if tok>8e5 else 1.5 if tok>2e5 else 3 if tok>5e4 else 6); steps=int(spe*passes*PX); ev=max(25,min(300,steps//10)); print(name,par,'numbers;',len(T),'recordings',tok,'decisions each pass;',steps,'steps',flush=True)
QU=queue.Queue(12); stop=False
def feed(w,W):
    rng=np.random.default_rng([seed,w]); e=0
    while not stop:
        for j,b in enumerate(batches(T,np.random.default_rng([seed,99,e]))):
            if j%W!=w: continue
            z=[x for x in(make(T[i],rng) for i in b) if x]
            if z: QU.put((*batch(z),z))
            if stop: return
        e+=1
for w in range(2): threading.Thread(target=feed,args=(w,2),daemon=True).start()
t0=time.time(); best=(9,9); log=[]; bad=0; wait=0; last=False
for i in range(steps):
    f=max((time.time()-t0)/60/cap,i/steps); 
    if f>=1: last=True
    for gg in opt.param_groups: gg['lr']=lr*min(1,(i+1)/min(200,steps*.1))*(.5+.5*math.cos(math.pi*min(1,f)))
    t=time.time(); x,g,k,z=QU.get(); wait+=time.time()-t; y=lab(z,x.shape[1]); hide=torch.rand(y.shape)<.12
    with torch.autocast('cpu',torch.bfloat16): w=m(x,g,k,hide,drop)
    a=y>=0; l=F.cross_entropy(w[a].float(),y[a]); opt.zero_grad(set_to_none=True); l.backward(); nn.utils.clip_grad_norm_(m.parameters(),1.); opt.step(); log.append(l.item())
    if i==20: print('21 steps',round(time.time()-t0,1),'s, waited',round(wait,1),flush=True)
    if (i+1)%ev==0 or i==steps-1 or last:
        v=check(m); print(f'{i+1:6d} {time.time()-t0:6.0f} s waited {wait:4.0f} | taught {np.mean(log[-ev:]):.4f} | not seen {v[0]:.4f}, wrong {100*v[1]:.2f} %',flush=True)
        if v[0]<best[0]: best=v; torch.save({'size':size,'m':m.state_dict(),'val':v,'par':par,'tok':tok,'hours':sum(r['T'] for r in T)/180000},D+f'm/{name}.pt'); bad=0
        else: bad+=1
        if bad>=4 or last: break
stop=True; print('done',name,'best',best,round(time.time()-t0),'s',flush=True); os._exit(0)
