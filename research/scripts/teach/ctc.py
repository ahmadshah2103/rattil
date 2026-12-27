# every(lp, ids): how well a whole recording fits when one sound is another one, for each place and each of the 42 sounds, and (43) when it is left out
import numpy as np
NEG=-1e30; L=np.logaddexp
def every(lp,ids):
    lp=lp.astype(np.float64); T,V=lp.shape; s=np.asarray(ids); K=len(s); y=lp[:,s]; b=lp[:,0]; same=np.r_[False,s[1:]==s[:-1]]
    # a sound may be written more than once while it is held
    As=np.full((T,K),NEG); Ab=np.full((T,K+1),NEG); As[0,0]=y[0,0]; Ab[0,0]=b[0]; IN=np.full((T,K),NEG); IN[0,0]=0
    for t in range(1,T):
        i=np.r_[Ab[t-1,0],np.where(same[1:],Ab[t-1,1:K],L(As[t-1,:K-1],Ab[t-1,1:K]))]; IN[t]=i
        As[t]=L(L(As[t-1],Ab[t-1,1:]),i)+y[t]; Ab[t,0]=Ab[t-1,0]+b[t]; Ab[t,1:]=L(Ab[t-1,1:],As[t-1])+b[t]
    # what follows after the place, entered at t
    B=np.full((T+1,K+1),NEG); bs=np.full(K,NEG); bb=np.full(K,NEG); bs[-1]=bb[-1]=0; B[T-1,:K]=y[T-1]+bs; B[T,K]=0
    for t in range(T-2,-1,-1):
        stay=L(y[t+1]+bs,b[t+1]+bb); nx=B[t+1,1:].copy(); nx[-1]=NEG; bs,bb=L(stay,nx),L(stay,nx); B[t,:K]=y[t]+bs
    end=L(As[-1],Ab[-1,1:]); own=float(end[-1]); out=np.full((K,V+1),NEG)
    ps=np.full((K,V),NEG); pb=ps.copy(); tot=ps.copy(); I=IN
    for t in range(T):
        n=L(L(ps,pb),I[t][:,None])+lp[t][None]; pb=L(pb,ps)+b[t]; ps=n; f=B[t+1,1:K+1] if t+1<=T else None
        tot=L(tot,L(ps,pb)+(B[t+1,1:])[:,None])
    out[:,:V]=tot; out[:,0]=NEG
    before=np.concatenate([Ab[:,:1],L(As,Ab[:,1:])],1) # after so many sounds, at t
    st=np.vstack([np.r_[0.,np.full(K,NEG)],before]) # at t-1
    for k in range(K): out[k,V]=np.logaddexp.reduce(st[:T+1,k]+(B[:T+1,k+1]))
    return own,out
if __name__=='__main__':
    # against the plain sum over all ways
    import itertools
    rng=np.random.default_rng(0)
    def brute(lp,ids):
        T,V=lp.shape; S=2*len(ids)+1; e=[0]*S; e[1::2]=ids; a=np.full(S,NEG); a[0]=lp[0,0]
        if S>1: a[1]=lp[0,e[1]]
        for t in range(1,T):
            n=np.full(S,NEG)
            for j in range(S):
                v=a[j]
                if j>0: v=L(v,a[j-1])
                if j>1 and j%2 and e[j]!=e[j-2]: v=L(v,a[j-2])
                if j%2==0 and j+0<S and j>0: pass
                if j%2==1 and j+1<S: v=L(v,a[j+1])
                n[j]=v+lp[t,e[j]]
            a=n
        return L(a[-1],a[-2]) if S>1 else a[-1]
    lp=rng.normal(size=(14,7))*2; lp-=np.logaddexp.reduce(lp,1)[:,None]; ids=[3,1,4,2]; own,o=every(lp,ids); print('own',own,brute(lp,ids)); w=0
    for k in range(4):
        for c in range(1,7):
            t=ids[:k]+[c]+ids[k+1:]
            if any(x==y for x,y in zip(t,t[1:])): continue
            w=max(w,abs(o[k,c]-brute(lp,t)))
        t=ids[:k]+ids[k+1:]; w=max(w,abs(o[k,7]-brute(lp,t)))
    print('largest difference',w)
