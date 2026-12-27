# Which shape of the official pages belongs to which word. The words of a line, and roughly where they stand, are known from our own pages.
import pickle,numpy as np,json,collections,time
from numba import njit
from where import WORK as E
K,P=pickle.load(open(E+'all.pkl','rb')); A={x['page']:x for x in json.load(open(E+'measured.json')).values()}; O=json.load(open(E+'lines.json'))['sheet']
# The first two pages are set smaller, with their first line further down. Here their boxes are brought to the measure of all others.
for _n in (1,2):
    _l=92.0 if _n%2==0 else 45.6; _x=lambda v:(v-191.3)*1.251+_l+122.5; _y=lambda v:(v-356.2)*1.251+82+26.72*14
    P[_n]=([(q[0],q[1],q[2],_x(q[3]),_y(q[4]),_x(q[5]),_y(q[6]),q[7]) for q in P[_n][0]],[(_x(r[0]),_y(r[1]),_x(r[2]),_y(r[3])) for r in P[_n][1]])
    _it=iter(sorted(A[_n]['pieces'],key=lambda q:(q['line'],-q['right']))); _p=[]
    _by={(q['v'],q['w']):q for q in A[_n]['pieces']}
    for _i,_r in enumerate(O[_n-1]):
        for _v,_w,_t in _r.get('p',[]): _p.append({**_by[_v,_w],'line':_i})
    A[_n]={**A[_n],'pieces':_p}
@njit(cache=True)
def path(C,nxt,go,jump):
    n,m=C.shape; c=C[0].copy(); B=np.zeros((n,m),np.int32)
    for i in range(1,n):
        b=int(np.argmin(c)); best=c[b]+jump; d=np.empty(m)
        for s in range(m):
            v=c[s]; w=s
            p=nxt[s]                       # the word drawn before this one
            if p>=0 and c[p]+go<v: v=c[p]+go; w=p
            if best<v: v=best; w=b
            d[s]=v+C[i,s]; B[i,s]=w
        c=d
    o=np.empty(n,np.int32); o[n-1]=int(np.argmin(c)); tot=c.min()
    for i in range(n-1,0,-1): o[i-1]=B[i,o[i]]
    return o,tot
PITCH=25.11
def grid(n):
    L,_=P[n]; T=[s for s in L if not s[7]]; return T
def page(n,rounds=3):
    T=[s for s in P[n][0] if not s[7]]; a=np.array([s[3:7] for s in T]); W=A[n]; row=O[n-1]
    x0=np.percentile(a[:,0],.3); x1=a[:,2].max();
    # the pitch is the same on all pages; the first line is found from where the shapes lie
    st=[]
    for l,r in enumerate(row):
        if r['is' if 'is' in r else 'middle'] in('name','basmala'): st.append((l,-9,r['is'],.2,.8))
    for q in W['pieces']:
        if q['w']!=-1: st.append((q['line'],q['v'],q['w'],q['left']/W['width'],q['right']/W['width']))
    return T,a,st,(x0,x1)
