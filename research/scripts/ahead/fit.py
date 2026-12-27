# Which kind of sound is being said in a row: nothing, a hum (m, n), a, i, u, or another letter. One linear step from the inner numbers.
import sys; sys.path.insert(0,'/work/dec/pk')
import numpy as np,glob,torch
torch.set_num_threads(4); C=['quiet','hum','a','i','u','other']
def load(d,every=1):
    X=[];Y=[];D=[]
    for p in range(4):
        x=np.fromfile(f'{d}/{p}.x','i1').reshape(-1,192); y=np.fromfile(f'{d}/{p}.y','i1').reshape(-1,2); X.append(x);Y.append(y[:,0]);D.append(y[:,1])
    return np.concatenate(X),np.concatenate(Y),np.concatenate(D)
def feats(x,y,k):
    # the row, and the mean of k rows on either side, never across the border between two moments
    n=len(x); f=np.clip(x.astype('f4')/32,-4,4); seg=np.cumsum(y==-9); c=np.concatenate([np.zeros((1,192),'f4'),np.cumsum(f,0,dtype='f8')])
    st=np.searchsorted(seg,seg,'left'); st=np.where(seg>0,st+1,st); en=np.searchsorted(seg,seg,'right'); i=np.arange(n); a=np.maximum(i-k,st); b=np.minimum(i+k+1,en); b=np.maximum(b,a+1)
    m=((c[np.minimum(b,n)]-c[a])/(b-a)[:,None]).astype('f4'); return np.hstack([f,m])
if __name__=='__main__':
    k=int(sys.argv[1]) if len(sys.argv)>1 else 2
    x,y,d=load('tr'); F=feats(x,y,k); ok=y>=0; F=torch.from_numpy(F[ok]); t=torch.from_numpy(y[ok].astype('i8')); mu=F.mean(0)*0
    W=torch.zeros(6,384,requires_grad=True); b=torch.zeros(6,requires_grad=True); cw=torch.bincount(t,minlength=6).float(); cw=(cw.sum()/6/cw)**.5
    opt=torch.optim.LBFGS([W,b],max_iter=120,history_size=12,line_search_fn='strong_wolfe')
    def cl(): opt.zero_grad(); l=torch.nn.functional.cross_entropy(F@W.T+b,t,weight=cw)+2e-5*(W**2).sum(); l.backward(); return l
    print('loss',float(opt.step(cl)),float(cl()))
    np.save(f'w{k}.npy',np.hstack([W.detach().numpy(),b.detach().numpy()[:,None]]).astype('f4'))
    X,Y,D=load('te'); G=feats(X,Y,k); o=Y>=0; z=(torch.from_numpy(G)@W.T+b).detach().numpy(); p=z.argmax(1)
    print('others: right',round(float((p[o]==Y[o]).mean()),3)); 
    for c in range(6): m=o&(Y==c); print(f'{C[c]:6} {m.sum():6}',' '.join(f'{C[j]} {(p[m]==j).mean():.3f}' for j in range(6)))
    for lo,hi in ((0,4),(4,8),(8,15),(15,30),(30,90)): m=o&(D>=lo)&(D<hi)&(Y==1); v=o&(D>=lo)&(D<hi)&(Y>=2)&(Y<=4); print(f'{lo*20:4}-{hi*20} ms before the end: hum known {(p[m]==1).mean():.3f}, vowel taken for a hum {(p[v]==1).mean():.3f}')
