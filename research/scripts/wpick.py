import numpy as np,collections
from roc import load
W={s:load(f'w-{s}-*.jsonl') for s in('lab','qdat','pro','st2','unl')}
def share(b,t): return np.mean([x>t for x in b]) if b else 1
R={'phone right':[r for r in W['lab'] if not r['m'] and r['L']=='correct'],'students':[r for r in W['qdat'] if not r['m']],'studio':[r for r in W['pro'] if not r['m']],'studio 2':[r for r in W['st2'] if not r['m']],'phone unlabelled':[r for r in W['unl'] if not r['m']]}
P={'phone':[r for s in('lab','qdat','unl') for r in W[s] if r['m'] and r['fit']>.5],'studio':[r for s in('pro','st2') for r in W[s] if r['m']]}
print({k:len(v) for k,v in R.items()},{k:len(v) for k,v in P.items()})
sel=lambda v:[r for r in v if r['by']]
print('status now  ',{k:dict(collections.Counter(r['st'] for r in v)) for k,v in R.items()}); print('  replaced  ',{k:dict(collections.Counter(r['st'] for r in v)) for k,v in P.items()})
def test(name,f):
    s=f'{name:34s} right words called different: '+' '.join(f"{k} {100*np.mean([f(r['by']) for r in sel(v)]):.2f}%" for k,v in R.items())+' | replaced words found: '
    s+=' '.join(f"{k} {100*np.mean([r['st'] in('missed','unsaid') or not r['by'] or f(r['by']) for r in v]):.0f}% (or a letter: {100*np.mean([r['st'] in('missed','unsaid') or not r['by'] or f(r['by']) or any(x>12 for x in r['by']) for r in v]):.0f}%)" for k,v in P.items()); print(s)
for t in(4,6,8):
    for c in(.34,.42,.5,.6): test(f'share above {t} is over {c}',lambda b:share(b,t)>(c if len(b)>3 else max(c,.6)))
for m in(5,6,7,8): test(f'mean of at most 13 is over {m}',lambda b:np.mean([min(13,max(0,x)) for x in b])>m)
