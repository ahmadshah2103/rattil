import numpy as np,collections
from roc import load
from qd import ID
import json; L=json.load(open('../qdat/labels.json'))
P=load('xp-*.jsonl'); R=[r for r in load('xr-*.jsonl') if r['L']=='correct']; Q=load('qs-*.jsonl')
for r in Q: r['n']=int(r['L'][1:])
nn=lambda r:max(r['all'][ID['ن']],r['all'][ID['م']],r['del']) if r['s'] in 'ں۾' else r['del']
def line(name,x): x=np.array(x); return f"{name} n={len(x)}: "+' '.join(f">{t}: {100*np.mean(x>t):.1f}%" for t in(-20,-15,-10,-7,-5,-3,-1,0,2,4))
for s in('ڇ','ں','۾'):
    print(s,line('studio',[nn(r) for r in P if r['s']==s])); print('  ',line('phone marked right',[nn(r) for r in R if r['s']==s]))
    k={'ڇ':('qalqalah',7),'ں':('noon_mokhfah_len',5)}.get(s)
    if k:
        for g,nm in((0,'students, experts say missing'),(1,'students, experts say there')): print('  ',line(nm,[nn(r) for r in Q if r['s']==s and r['w']==k[1] and (L[r['n']][k[0]]!=0)==bool(g)]))
print('bounce by letter, studio:',{b:(sum(1 for r in P if r['s']=='ڇ' and r['prev']==b),sum(1 for r in P if r['s']=='ڇ' and r['prev']==b and r['del']>-3)) for b in 'قطبجد'},' phone right:',{b:(sum(1 for r in R if r['s']=='ڇ' and r['prev']==b),sum(1 for r in R if r['s']=='ڇ' and r['prev']==b and r['del']>-3)) for b in 'قطبجد'})
