# A tiny listener: from the 192 numbers of each 20 ms, is this a reciting voice? Learned from the rows in which the listening model believes to hear a sound.
import sys; sys.path.insert(0,'/work/train/sk')
import numpy as np,glob,os,sys,re
D='/work/din/'
def rows(o,wide=0):
    p=np.fromfile(o+'.lp','f4').reshape(-1,2); x=np.fromfile(o+'.i8','i1').reshape(-1,192).astype('f4')/32
    n=min(len(p),len(x)); return x[:n],p[:n]
def runs(p):
    # each sound that was heard clearly: from, to
    out=[]; last=0
    for t,(k,l) in enumerate(p):
        if k and l>np.log(.5):
            if k==last and out and out[-1][1]==t: out[-1][1]=t+1
            else: out.append([t,t+1])
            last=k
        elif not k: last=0
    return out
def load(d,names,cap=150):
    X=[];Y=[];G=[]
    for i,(f,y) in enumerate(names):
        x,p=rows(d+f); r=runs(p)
        if not r: continue
        ix=sorted({t for a,b in r for t in range(a,b)}); ix=ix if len(ix)<=cap else sorted(np.random.default_rng(i).choice(ix,cap,replace=False)); X.append(x[ix]); Y+= [y]*len(ix); G+=[i]*len(ix)
    return np.concatenate(X),np.array(Y,'f4'),np.array(G)
kind=lambda f: 'voice' if f.startswith(('voice','reta')) else 'talk' if 'talk' in f else 'vocal' if 'vocal' in f else 'music' if 'music' in f else 'noise'
def train(X,Y,W,l2=3e-4,it=60):
    # logistic regression with a second order method
    from scipy.optimize import minimize
    mu,sd=X.mean(0),X.std(0)+1e-3; Z=np.c_[(X-mu)/sd,np.ones(len(X),'f4')].astype('f4'); W=(W/W.sum()).astype('f4')
    def f(w):
        q=Z@w.astype('f4'); l=np.logaddexp(0,q)-Y*q; g=Z.T@(W*(1/(1+np.exp(-q))-Y)); r=np.append(w[:-1],0); return float((W*l).sum()+l2/2*(r@r)),(g+l2*r).astype('f8')
    w=minimize(f,np.zeros(Z.shape[1]),jac=True,method='L-BFGS-B',options={'maxiter':it}).x
    return w[:-1]/sd,w[-1]-(w[:-1]/sd*mu).sum()
def auc(a,b):
    a=np.asarray(a);b=np.asarray(b); o=np.argsort(np.concatenate([a,b]),kind='stable'); r=np.empty(len(o)); r[o]=np.arange(len(o)); return (r[:len(a)].sum()-len(a)*(len(a)-1)/2)/len(a)/len(b)
if __name__=='__main__':
    fs=[os.path.basename(f)[:-3] for f in glob.glob(D+'in/*.i8')]; ts=[os.path.basename(f)[:-3] for f in glob.glob(D+'int/*.i8')]
    for talk in (0,1):
        tr=[(f,1. if kind(f)=='voice' else 0.) for f in fs if talk or kind(f)!='talk']; X,Y,G=load(D+'in/',tr)
        # every kind weighs the same, and every recording within it
        kk=np.array([kind(f) for f,_ in tr])[G]; W=np.zeros(len(Y)); 
        for k in set(kk): m=kk==k; W[m]=1/m.sum()*(len(set(kk))-1 if k=='voice' else 1)
        c=np.bincount(G,minlength=len(tr))[G]; w,b=train(X,Y,W); np.save(D+f'probe{talk}.npy',np.append(w,b)); q=X@w+b
        print('learned with talk' if talk else 'learned without talk',X.shape,'rows right:',{k:round(float(((q>0)==(k=='voice'))[kk==k].mean()),3) for k in sorted(set(kk))})
        S={}
        for f in ts:
            x,p=rows(D+'int/'+f); r=runs(p); z=x@w+b
            if r: S[f]=[float(z[a:e].mean()) for a,e in r]
        for n in (1,2,3,4,6):
            V=[np.mean(s[:n]) for f,s in S.items() if kind(f)=='voice' and len(s)>=n]
            print(f' first {n} sounds: ',{k:round(float(auc(V,[max(np.convolve(s,np.ones(n)/n,'valid')) for f,s in S.items() if kind(f)==k and len(s)>=n])),3) for k in ('vocal','music','noise','talk')},'voices',len(V))
