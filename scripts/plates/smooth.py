# The same outlines with fewer curves: neighbouring ones are joined where a single one stays within TOL of them.
import pickle,numpy as np,time,sys,concurrent.futures as cf
from numba import njit
from where import WORK as E
TOL=float(sys.argv[1]) if len(sys.argv)>1 else .03
@njit(cache=True)
def bez(p,t):
    u=1-t; return u*u*u*p[0]+3*u*u*t*p[1]+3*u*t*t*p[2]+t*t*t*p[3]
@njit(cache=True)
def unit(v):
    n=np.sqrt(v[0]**2+v[1]**2); return v/n if n>1e-9 else v*0
@njit(cache=True)
def ends(S,i):
    # the directions in which a segment begins and ends
    a=S[i]; d=np.zeros((2,2))
    for k in range(1,4):
        v=a[k]-a[0]
        if v[0]**2+v[1]**2>1e-7: d[0]=unit(v); break
    for k in range(2,-1,-1):
        v=a[3]-a[k]
        if v[0]**2+v[1]**2>1e-7: d[1]=unit(v); break
    return d
@njit(cache=True)
def fit(S,i,j,D,tol):
    # one curve for the segments i to j-1
    m=8; n=(j-i)*m+1; Q=np.zeros((n,2)); Q[0]=S[i,0]
    for a in range(i,j):
        for b in range(1,m+1): Q[(a-i)*m+b]=bez(S[a],b/m)
    t=np.zeros(n)
    for a in range(1,n): t[a]=t[a-1]+np.sqrt(((Q[a]-Q[a-1])**2).sum())
    L=t[-1]
    if L<1e-6: return False,S[i]
    t/=L; T1=D[i,0]; T2=-D[j-1,1]; P=np.zeros((4,2)); P[0]=Q[0]; P[3]=Q[-1]
    for it in range(4):
        c00=c01=c11=x0=x1=0.
        for a in range(n):
            u=1-t[a]; b1=3*u*u*t[a]; b2=3*u*t[a]*t[a]; A1=T1*b1; A2=T2*b2; r=Q[a]-(P[0]*(u*u*u+b1)+P[3]*(b2+t[a]**3))
            c00+=(A1*A1).sum(); c01+=(A1*A2).sum(); c11+=(A2*A2).sum(); x0+=(A1*r).sum(); x1+=(A2*r).sum()
        det=c00*c11-c01*c01
        if abs(det)<1e-12: return False,P
        a1=(x0*c11-x1*c01)/det; a2=(c00*x1-c01*x0)/det
        if a1<1e-3*L or a2<1e-3*L or a1>3*L or a2>3*L: return False,P
        P[1]=P[0]+T1*a1; P[2]=P[3]+T2*a2
        # move every point to the place on the curve that is nearest to it
        e=0.
        for a in range(1,n-1):
            for _ in range(2):
                u=1-t[a]; d=bez(P,t[a])-Q[a]; d1=3*(u*u*(P[1]-P[0])+2*u*t[a]*(P[2]-P[1])+t[a]**2*(P[3]-P[2])); d2=6*(u*(P[2]-2*P[1]+P[0])+t[a]*(P[3]-2*P[2]+P[1])); q=(d1*d1).sum()+(d*d2).sum()
                if abs(q)>1e-12: t[a]=min(1.,max(0.,t[a]-(d*d1).sum()/q))
            d=bez(P,t[a])-Q[a]; e=max(e,(d*d).sum())
        if e<tol*tol: return True,P
        if e>25*tol*tol: return False,P
    return False,P
@njit(cache=True)
def smooth(S,line,tol):
    n=len(S); D=np.zeros((n,2,2)); out=np.zeros((n,4,2)); ln=np.zeros(n,np.uint8); k=0
    for i in range(n): D[i]=ends(S,i)
    i=0
    while i<n:
        best=i+1; P=S[i].copy(); j=i+2
        while j<=n and j-i<=14:
            c=(D[j-2,1]*D[j-1,0]).sum()          # a corner stays a corner
            if c<.985: break
            ok,Pn=fit(S,i,j,D,tol)
            if ok: best=j; P=Pn
            elif j-best>2: break
            j+=1
        out[k]=P; ln[k]=1 if (best==i+1 and line[i]) else 0; k+=1; i=best
    return out[:k],ln[:k]
def segs(o,c):
    p=[(c[i],c[i+1]) for i in range(0,len(c),2)]; S=[];L=[];z=p[0];q=1
    for ch in o[1:]:
        if ch=='l': a=p[q]; q+=1; S.append((z,z,a,a)); L.append(1)
        elif ch=='c': S.append((z,p[q],p[q+1],p[q+2])); a=p[q+2]; q+=3; L.append(0)
        elif ch=='v': S.append((z,z,p[q],p[q+1])); a=p[q+1]; q+=2; L.append(0)
        else: S.append((z,p[q],p[q+1],p[q+1])); a=p[q+1]; q+=2; L.append(0)
        z=a
    if abs(z[0]-p[0][0])+abs(z[1]-p[0][1])>1e-3: S.append((z,z,p[0],p[0])); L.append(1)
    return np.array(S,float).reshape(-1,4,2),np.array(L,np.uint8)
def part(q):
    return [smooth(*segs(o,c),TOL) for o,c in q]
if __name__=='__main__':
    t=time.time(); K,_=pickle.load(open(E+'all.pkl','rb')); RAW=pickle.load(open(E+'rawshapes.pkl','rb')); part([(K[0][0],RAW[0])]); J=[(K[i][0],RAW[i]) for i in range(len(K))]; N=1500
    with cf.ProcessPoolExecutor(4) as ex: R=[r for q in ex.map(part,[J[i:i+N] for i in range(0,len(J),N)]) for r in q]
    pickle.dump(R,open(E+'smooth.pkl','wb')); print('segments before',sum(len(k[0])-1 for k in K),'now',sum(len(r[0]) for r in R),round(time.time()-t),'s')
