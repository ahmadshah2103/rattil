# As probe2, with the mixed recordings: who is heard at that moment? probe3.py <half widths of the windows> <save as>
import numpy as np,glob,os,sys,json,importlib.util
sp=importlib.util.spec_from_file_location('probe','/work/din/probe.py'); P=importlib.util.module_from_spec(sp); sp.loader.exec_module(P); D=P.D; kind=P.kind
WIDE=[tuple(int(u) for u in v.split(':')) for v in sys.argv[1].split(',') if v]; NAME=sys.argv[2]; rng=np.random.default_rng(1)
def feat(x,ix,ends=None):
    # the means of what came before and after; `ends`: up to this row it has been heard so far
    n=len(x); c=np.vstack([np.zeros((1,192)),np.cumsum(x,0,dtype='f8')]); out=[x[ix]]; e=np.full(len(ix),n) if ends is None else ends
    for r,f in WIDE:
        a=np.maximum(ix-r,0); b=np.minimum(np.minimum(ix+f+1,n),e); out.append((c[b]-c[a])/(b-a)[:,None])
    return np.concatenate(out,1).astype('f4')
GOOD=set(json.load(open(D+'good.json'))); ok=lambda f: not('reta' in f) or f in GOOD
def items(d,md):
    out=[(d+f,kind(f),None) for f in sorted(os.path.basename(g)[:-3] for g in glob.glob(D+d+'*.i8')) if ok(f)]
    return out+[(md+f,'mix'+f[3],1) for f in sorted(os.path.basename(g)[:-3] for g in glob.glob(D+md+'*.i8'))]
X=[];Y=[];K=[]
for i,(f,k,m) in enumerate(items('in/','mixl/')):
    if k=='talk': continue
    x,p=P.rows(D+f); lab=np.fromfile(D+f+'.lab','i1')[:len(x)] if m else np.full(len(x),1 if k=='voice' else -1)
    ix=np.array([t for a,b in P.runs(p) for t in range(a,b) if t<len(lab) and lab[t]],dtype=int)
    if not len(ix): continue
    if len(ix)>110: ix=np.sort(rng.choice(ix,110,replace=False))
    ends=np.minimum(len(x),ix+1+rng.integers(0,60,len(ix))) # live, not much of what follows is known yet
    X.append(feat(x,ix,ends)); Y.append(lab[ix]>0); K+=[(k if not m else 'mix')+('+' if v>0 else '-') for v in lab[ix]]
X=np.concatenate(X);Y=np.concatenate(Y).astype('f4');K=np.array(K);W=np.zeros(len(Y)); share={'voice+':3,'mix+':3,'mix-':2,'vocal-':2,'music-':1,'noise-':1}
for k in set(K): m=K==k; W[m]=share[k]/m.sum()
w,b=P.train(X,Y,W,l2=float(os.environ.get('L2','3e-4')),it=150); np.save(D+NAME+'.npy',np.append(w,b))
for future in (99,3):
    own={};other={}
    for f,k,m in items('int/','mixt/'):
        x,p=P.rows(D+f); r=P.runs(p)
        if not r: continue
        lab=np.fromfile(D+f+'.lab','i1') if m else np.full(len(x),1 if k=='voice' else -1); mid=np.array([(a+e)//2 for a,e in r]); end=np.array([min(len(x),e+future) for a,e in r]); z=feat(x,mid,end)@w+b; l=lab[np.minimum(mid,len(lab)-1)]
        g=k if not m else {'0':'cough first','1':'cough first','2':'then other','3':'over music','4':'over music'}[k[3]]
        if g=='over music': g+=' snr'+f.split('snr')[1].split('_')[0]
        own.setdefault(g,[]).append(z[l>0]); other.setdefault(g,[]).append(z[l<0])
    J=lambda d,k: np.concatenate(d[k]) if k in d and len(d[k]) else np.array([])
    print(NAME,WIDE,X.shape,'all is known' if future>9 else 'just heard')
    for t in (-2,-1,0,1): print(f'  at {t:3}: lost of the voice',{k:f'{100*float((J(own,k)<t).mean()):.1f}%/{len(J(own,k))}' for k in sorted(own) if len(J(own,k))},'\n          stays of others',{k:f'{100*float((J(other,k)>t).mean()):.1f}%' for k in sorted(other) if len(J(other,k))>20})
