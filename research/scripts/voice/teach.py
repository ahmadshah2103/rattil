import json,glob,random,itertools
import numpy as np
R=[json.loads(l) for f in sorted(glob.glob('te?.jsonl')) for l in open(f)]; T=[r for r in R if r['twice']]; G=[r for r in T if r['teacher']['ok'] and r['children']['ok']]
print(len(R),'verses,',len(T),'said twice,',len(G),'followed completely in both halves')
def vec(w): return np.array([x if x is not None else np.nan for q in w for x in (q or [None]*6)],float)
def sim(a,b):
    m=~np.isnan(a)&~np.isnan(b)
    if len(a)!=len(b) or m.sum()<12: return None
    x,y=a[m]-np.median(a[m]),b[m]-np.median(b[m])
    if x.std()<.3 or y.std()<.3: return None
    return float(np.corrcoef(x,y)[0,1]),float(np.median(np.abs(x-y))),float(np.mean(np.abs(x-y)<1.0)),float(np.median(b[m])-np.median(a[m]))
q=lambda v:' '.join(f'{x:.2f}' for x in np.percentile(v,[10,25,50,75,90]))
P=[(r['v'],sim(vec(r['teacher']['words']),vec(r['children']['words']))) for r in G]; P=[p for p in P if p[1]]
print('children right after the teacher: likeness',q([p[1][0] for p in P]),'| median distance, semitones',q([p[1][1] for p in P]),'| within a semitone',q([p[1][2] for p in P]),'| children higher by',q([p[1][3] for p in P]))
random.seed(2); C=[]
by={}
for r in G: by.setdefault(len(r['teacher']['words']),[]).append(r)
for k,rs in by.items():
    for a,b in itertools.permutations(rs,2):
        s=sim(vec(a['teacher']['words']),vec(b['children']['words']))
        if s: C.append(s)
print('chance (children on another verse of equal length), ',len(C),': likeness',q([c[0] for c in C]),'| distance',q([c[1] for c in C]),'| within a semitone',q([c[2] for c in C]))
a=[p[1][0] for p in P]; c=[x[0] for x in C]; print('told apart: AUC %.3f by likeness, %.3f by distance'%(np.mean([[x>y for y in c] for x in a]),np.mean([[x[1][1]<y[1] for y in C] for x in P])))
print('lowest:',sorted((round(p[1][0],2),p[0]) for p in P)[:8]); print('highest:',sorted((round(p[1][0],2),p[0]) for p in P)[-8:])
print('pace teacher/children:',q([r['children']['pace']/r['teacher']['pace'] for r in G]))
