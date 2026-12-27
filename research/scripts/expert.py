# the experts' transcripts of the 159 students give the truth for every sound: which method agrees best with them?
import json,numpy as np,collections,sys
from roc import load
from auc import auc
L=json.load(open('../qdat/labels.json'))
LONG={'ا','ۥ','ۦ'}
def collapse(s):
    out=[]; 
    for ch in s.replace(' ',''):
        if out and out[-1]==ch: continue
        out.append(ch)
    return out
def align(a,b,ca,cb):
    # edit distance with cheap swaps inside a class
    n,m=len(a),len(b); D=np.zeros((n+1,m+1)); D[:,0]=np.arange(n+1)*1.0; D[0,:]=np.arange(m+1)*1.0
    cost=lambda x,y:0 if x==y else (0.9 if (x in ca)==(y in ca) else 1.7)
    for i in range(1,n+1):
        for j in range(1,m+1): D[i,j]=min(D[i-1,j]+1,D[i,j-1]+1,D[i-1,j-1]+cost(a[i-1],b[j-1]))
    i,j=n,m; r=[None]*n
    while i or j:
        if i and j and abs(D[i,j]-D[i-1,j-1]-cost(a[i-1],b[j-1]))<1e-9: r[i-1]=b[j-1]; i-=1;j-=1
        elif i and abs(D[i,j]-D[i-1,j]-1)<1e-9: r[i-1]=''; i-=1
        else: j-=1
    return r
V=set('\u064E\u064F\u0650')|LONG
def truth(prefix):
    R=[r for r in load(prefix+'-*.jsonl') if not r.get('m')]; by=collections.defaultdict(list)
    for r in R: by[(int(r['L'][1:]))].append(r)
    out=[]
    for n,rs in by.items():
        bps=collections.Counter(r['bp'] for r in rs); 
        if len(bps)>1: continue   # one breath only, so that the transcript fits
        rs.sort(key=lambda r:r['i']); said=align([r['s'] for r in rs],collapse(L[n]['phonetic_transcript']),V,V)
        for r,x in zip(rs,said): r['said']=x; out.append(r)
    return out
if __name__=='__main__':
  for nm in ('qs','qt','qf'):
    R=[r for r in truth(nm) if r['kind'] in('cons','vowel')]; ok=[r for r in R if r['said']==r['s']]; bad=[r for r in R if r['said']!=r['s']]
    # a missing short vowel beside its long one, or a last letter, is a matter of writing
    bad=[r for r in bad if not(r['said']=='' and r['nk']=='long')]
    print('==',nm,'sounds right',len(ok),'wrong',len(bad),collections.Counter(r['s']+'→'+(r['said'] or '∅') for r in bad).most_common(30))
    for kind in('cons','vowel'):
        a=[r for r in ok if r['kind']==kind]; b=[r for r in bad if r['kind']==kind]
        if not b: continue
        so=lambda r:-np.log(max(r['p'],1e-4)); sn=lambda r:max(r['sub'],r['del'])
        fo=sum(r['old'] or r['st']!='ok' for r in a); ho=sum(r['old'] or r['st']!='ok' for r in b)
        s=f"{kind}: now flags {fo}/{len(a)} right, {ho}/{len(b)} wrong | AUC now {auc([so(r) for r in a],[so(r) for r in b]):.3f} new {auc([sn(r) for r in a],[sn(r) for r in b]):.3f} | new"
        x=np.sort([sn(r) for r in a])[::-1]; y=np.array([sn(r) for r in b])
        for f in (fo,5,10,20,40): th=x[min(f,len(x)-1)]; s+=f"  {f}/{len(a)} → {np.sum(y>th)}/{len(b)} (>{th:.1f})"
        print('  ',s)
