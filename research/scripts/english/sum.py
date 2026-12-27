# sum.py <names> <files…>: words wrong and names right or invented, for each strength
import json,re,sys,collections
def wer(a,b):
    p=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        q=[i]
        for j,y in enumerate(b,1): q.append(min(p[j]+1,q[j-1]+1,p[j-1]+(x!=y)))
        p=q
    return p[-1]
N=set(sys.argv[1].split(',')); R=[json.loads(l) for f in sys.argv[2:] for l in open(f)]
for b in R[0]['h']:
    e=n=hit=tot=0; w=collections.Counter()
    for r in R:
        a=re.sub(r"[^a-z' ]",' ',r['text'].replace('-',' ')).split(); h=r['h'][b].split(); e+=wer(a,h); n+=len(a); A=collections.Counter(x for x in a if x in N); B=collections.Counter(x for x in h if x in N); tot+=sum(A.values()); hit+=sum((A&B).values()); w+=B-A
    print(f'{b:>6s}: {len(R)} recordings, {n} words, wrong {e/n:.2%}, names {hit}/{tot}, invented {sum(w.values())}')
