# Which rule would begin a verse with talk or noise, and how much later (or never) with a real recitation, by its circumstances.  rule2.py <runs…>
import json,glob,sys,itertools
R=list({(r:=json.loads(l))['name']:r for n in sys.argv[1:] for f in glob.glob(f'out/{n}-*.jsonl') for l in open(f)}.values()); good={x[-4:] for x in json.load(open('good.json')) if x.startswith('reta')}
G={}
for r in R:
    k=r['name'].split('/')[0]
    if k=='reta' and r['name'][-4:] not in good: continue
    G.setdefault('noise' if k.startswith(('noise','music','vocal')) else k,[]).append(r)
def first(r,rule):
    for x in r['trail']:
        if x[2] and x[3]==0 and x[4] and rule(x): return x[0]
VO=[k for k in G if k not in('noise','talk')]; base={k:[first(r,lambda x:x[5]>=2) for r in G[k]] for k in VO}
print({k:len(v) for k,v in G.items()},'never by the present rule:',{k:sum(b is None for b in base[k]) for k in VO})
def show(name,rule):
    s=f"{name:26} talk {sum(first(r,rule) is not None for r in G.get('talk',[]))} noise {sum(first(r,rule) is not None for r in G.get('noise',[]))} |"
    for k in VO:
        f=[first(r,rule) for r in G[k]]; d=sorted(b-a for a,b in zip(base[k],f) if a and b); s+=f" {k}: lost {sum(a is not None and b is None for a,b in zip(base[k],f))} +{d[len(d)//2]:.2f}/{d[int(len(d)*.9)]:.2f}"
    print(s)
show('2 (now)',lambda x:x[5]>=2)
B=lambda x:x[5]>=3 and x[5]>=.75*x[6] and (x[7]>=6 or x[5]>=8)
show('built in',B)
for n,q,l in itertools.product((1,2,3),(.5,.6),(7,8,9,10)): show(f'or {n} of {q}, lead {l}',lambda x:B(x) or (x[5]>=n and x[5]>=q*x[6] and x[7]>=l))
