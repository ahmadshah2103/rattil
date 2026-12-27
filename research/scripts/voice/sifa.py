import sys,json,numpy as np,collections
S='/work/'; sys.path.insert(0,S+'ml')
from heads import weights,logits
from numpy.linalg import lstsq
W=weights(); L=[json.loads(l) for l in open(S+'voice/spots.jsonl')]
HV=set('خصضغطقظ')
def auc(a,b):
    a=np.asarray(a,float);b=np.asarray(b,float);o=np.argsort(np.concatenate([a,b]),kind='stable');v=np.concatenate([a,b])[o];rk=np.empty(len(o));rk[o]=np.arange(1,len(o)+1);return (rk[:len(a)].sum()-len(a)*(len(a)+1)/2)/len(a)/len(b)
def lpcf(x,sr=10000,order=10):
    x=x*np.hamming(len(x)); r=np.correlate(x,x,'full')[len(x)-1:len(x)+order]
    if r[0]<=0: return None
    from scipy.linalg import solve_toeplitz
    try: a=solve_toeplitz(r[:order]*np.r_[1.0001,np.ones(order-1)],r[1:order+1])
    except Exception: return None
    z=np.roots(np.r_[1,-a]); z=z[np.imag(z)>0.01]; f=np.angle(z)*sr/2/np.pi; bw=-np.log(np.abs(z))*sr/np.pi
    f=sorted(f[(bw<700)&(f>200)&(f<4500)]); return f
from scipy.signal import resample_poly
def f2(pcm,t0,t1):
    """second formant in the middle of a vowel, Hz"""
    a,b=int(t0*16000),int(t1*16000); m=(a+b)//2; h=max(200,min(400,(b-a)//2)); y=pcm[max(0,m-h):m+h]
    if len(y)<300: return np.nan
    y=resample_poly(y,5,8); y=np.append(y[0],y[1:]-.97*y[:-1]); f=lpcf(y)
    if not f or len(f)<2: return np.nan
    # the lowest formant is F1 (<1100), the next above 750 is F2
    g=[v for v in f if v>750 and v<2600]
    if f[0]<750 and g: return g[0]
    return f[1] if f[1]<2600 else np.nan

def ctc(T,seqs):
    """log-likelihood of several label sequences of the same length"""
    B=len(seqs);S_=len(seqs[0]);K=2*S_+1; E=np.zeros((B,K),int); E[:,1::2]=seqs; a=np.full((B,K),-1e30); a[:,0]=T[0,0]; a[:,1]=T[0][E[:,1]]
    skip=np.zeros((B,K),bool); skip[:,3::2]=E[:,3::2]!=E[:,1:-2:2]
    for t in range(1,len(T)):
        p1=np.concatenate([np.full((B,1),-1e30),a[:,:-1]],1); p2=np.where(skip,np.concatenate([np.full((B,2),-1e30),a[:,:-2]],1),-1e30)
        m=np.maximum(np.maximum(a,p1),p2); a=m+np.log(np.exp(a-m)+np.exp(p1-m)+np.exp(p2-m))+T[t][E]
    return np.logaddexp(a[:,-1],a[:,-2])
rows=[]
for e in L:
    T=logits(np.load(S+'voice/hid/'+e['id']+'.npy').astype(np.float64),W,'tafkheem_or_taqeeq'); P=e['phones']; hv=set(e['heavy']); G=[i for i,p in enumerate(P) if p[2] in('cons','long','nasal')]; pcm=np.fromfile(S+'ml/'+e['file'],np.int16)/32768
    # heavy and "slightly heavy" count as one
    U=np.stack([T[:,0],np.logaddexp(T[:,1],T[:,3]),T[:,2]],1)
    lab=[];
    for k,i in enumerate(G):
        if P[i][2]=='cons': lab.append(1 if i in hv else 2)
        else: lab.append(1 if P[i][0]=='ا' and k and lab[-1]==1 and P[i][2]=='long' else 2)
    y=np.array(lab); Q=[y]; tg=[k for k,i in enumerate(G)]
    for k in tg: z=y.copy(); z[k]=3-z[k]; Q.append(z)
    ll=ctc(U,Q)
    for j,k in enumerate(tg):
        i=G[k]; d=ll[0]-ll[j+1]; llr=d if y[k]==1 else -d # > 0: sounds heavy
        nx=P[i+1] if i+1<len(P) else None
        r=dict(id=e['id'],set=e['set'],who=e['who'],sex=e['sex'],label=e['label'],i=i,s=P[i][0],kind=P[i][2],v=nx[0] if nx else '',heavy=bool(y[k]==1),llr=float(llr))
        if P[i][0] in 'رل' and e['set']=='phone' or P[i][0]=='ا':
            at=lambda f:(f+.5)*.02-.4
            if P[i][2]=='cons' and nx and nx[0]=='َ':
                nn=P[i+2] if i+2<len(P) else None; t0=at(nx[3])-.01; t1=(at(nn[3]) if nn else at(nx[4])+.05); r['f2']=float(f2(pcm,t0,min(t1,t0+.12)))
            elif P[i][2]=='long': r['f2']=float(f2(pcm,at(P[i][3]),at(P[i][4])+.02))
        rows.append(r)
json.dump(rows,open(S+'voice/sifa.json','w'))
for st in ('pro','phone'):
    print('==',st)
    for name,sel in (('always heavy letters',lambda r:r['s'] in HV),('always light letters',lambda r:r['s'] not in HV and r['s'] not in 'رلا' and r['kind']=='cons'),('r',lambda r:r['s']=='ر'),('l',lambda r:r['s']=='ل'),('long a',lambda r:r['s']=='ا')):
        for h in (True,False):
            Q=[r for r in rows if r['set']==st and sel(r) and r['heavy']==h]
            if Q: v=np.array([r['llr'] for r in Q]); print(f"  {name:22s} expected {'heavy' if h else 'light'}: {len(Q):5d}  heard as expected {100*np.mean((v>0)==h):5.1f} %, clearly otherwise (>3) {100*np.mean((v<-3) if h else (v>3)):4.1f} % | 5/50/95 %:",np.percentile(v,[5,50,95]).round(1))
