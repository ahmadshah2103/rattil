import sys,ctypes,json,math,numpy as np; S='/work/'; D=S+'dec/'; sys.path.insert(0,D+'pk')
import torch,torch.nn as nn,torch.nn.functional as F
C=ctypes.CDLL(D+'align.so'); OFF=np.array([-8,-5,-3,-1,0,1,3,5,8]); NONE=43; O=44; NEAR=10
SIZES={'a':(8,24,1,2),'b':(32,96,2,4),'c':(96,256,3,4),'d':(128,448,4,7),'e':(192,640,5,10)}
def align(q,ids):
    q=np.ascontiguousarray(q); T,V=q.shape; a=np.asarray(ids,np.int32); at=np.zeros(len(a),np.int32); c=ctypes.c_int(); P=ctypes.c_void_p
    ok=C.align(q.ctypes.data_as(P),T,V,a.ctypes.data_as(P),len(a),168,at.ctypes.data_as(P),ctypes.byref(c)); return at if ok else None
def gather(h,at):
    # what is heard around each place: nine moments of 20 ms, and the middle of all between its neighbours
    T=len(h); X=h[np.clip(at[:,None]+OFF,0,T-1)]; lo=np.r_[max(0,at[0]-8),at[:-1]]; hi=np.r_[at[1:],min(T-1,at[-1]+8)]+1; cs=np.r_[np.zeros((1,h.shape[1]),np.float32),np.cumsum(h,0,dtype=np.float32)]; m=(cs[hi]-cs[lo])/(hi-lo)[:,None]
    g=np.stack([np.log1p(at-lo),np.log1p(hi-1-at)],1).astype(np.float32)-2; return np.concatenate([X.astype(np.float32),m[:,None]],1)/32,g
class Block(nn.Module):
    def __init__(s,d,h):
        super().__init__(); s.h=h; s.n1=nn.LayerNorm(d); s.n2=nn.LayerNorm(d); s.q=nn.Linear(d,3*d); s.o=nn.Linear(d,d); s.f=nn.Sequential(nn.Linear(d,4*d),nn.GELU(),nn.Linear(4*d,d)); s.r=nn.Parameter(torch.zeros(h,2*NEAR+1))
    def forward(s,x,m,rel,p):
        B,N,d=x.shape; q,k,v=s.q(s.n1(x)).view(B,N,3,s.h,d//s.h).permute(2,0,3,1,4); a=s.r[:,rel][None].to(q.dtype)+m; y=F.scaled_dot_product_attention(q,k,v,attn_mask=a.to(q.dtype)).transpose(1,2).reshape(B,N,d); x=x+F.dropout(s.o(y),p,s.training); return x+F.dropout(s.f(s.n2(x)),p,s.training)
class Decide(nn.Module):
    """ State: the sound around each place. Options: 42 sounds or nothing. It never sees what is written. """
    def __init__(s,size,k=192):
        super().__init__(); p,d,L,h=SIZES[size]; s.i=nn.Linear(k,p); s.j=nn.Linear(10*p+2,d); s.mask=nn.Parameter(torch.zeros(d)); s.b=nn.ModuleList(Block(d,h) for _ in range(L)); s.n=nn.LayerNorm(d); s.out=nn.Linear(d,O)
        for b in s.b: nn.init.zeros_(b.o.weight); nn.init.zeros_(b.f[2].weight)
    def forward(s,x,g,n,hide=None,p=0.):
        B,N=x.shape[:2]; y=s.j(torch.cat([F.gelu(s.i(x)).flatten(2),g],-1)); y=F.dropout(y,p,s.training)
        if hide is not None: y=torch.where(hide[...,None],s.mask.to(y.dtype),y)
        i=torch.arange(N); r=i[None]-i[:,None]; rel=r.clamp(-NEAR,NEAR)+NEAR; far=(r.abs()>NEAR)[None]|(i[None,None]>=n[:,None,None]); far=far&~torch.eye(N,dtype=torch.bool)[None]; m=torch.zeros(B,1,N,N).masked_fill(far[:,None],-1e4)
        for b in s.b: y=b(y,m,rel,p)
        return s.out(s.n(y))
def batch(L):
    N=max(len(x[0]) for x in L); X=np.zeros((len(L),N)+L[0][0].shape[1:],np.float32); G=np.zeros((len(L),N,2),np.float32)
    for i,z in enumerate(L): X[i,:len(z[0])]=z[0]; G[i,:len(z[1])]=z[1]
    return torch.from_numpy(X),torch.from_numpy(G),torch.tensor([len(z[0]) for z in L])
