import numpy as np,collections,zlib
from roc import load
Z={s:load(f'z-{s}-*.jsonl') for s in('lab','qdat','pro','st2','unl')}
half=lambda r:zlib.crc32(('x'+str(r['who'])).encode())%2
KEEP=lambda r:r['kind'] in('cons','vowel') and not(r['o']=='' and (r['nk'] in('bounce','long') or r['i']==r['n']-1))
def neg(s,f=lambda r:True): return [r for r in Z[s] if not r['m'] and r['kind'] in('cons','vowel') and r['st']=='ok' and f(r)]
def pos(s,t,f=lambda r:True): return [r for r in Z[s] if r['m']==t and r['kind'] in('cons','vowel') and f(r)]
A={'phone right':neg('lab',lambda r:r['L']=='correct' and half(r)==0),'students':neg('qdat',lambda r:half(r)==0 and r['s']!='ب'),'studio':neg('pro')}
B={'phone right':neg('lab',lambda r:r['L']=='correct' and half(r)==1),'students':neg('qdat',lambda r:half(r)==1 and r['s']!='ب'),'studio 2':neg('st2'),'phone unlabelled':neg('unl')}
PA=[('phone',s) for s in('lab','qdat')]
def rate(R,th,kind=None):
    q=[r for r in R if kind is None or r['kind']==kind]; return 100*np.mean([KEEP(r) and r['by']>th for r in q])
def caught(R,th): return 100*np.mean([r['st']!='ok' or (KEEP(r) and r['by']>th) for r in R])
def old(R): return 100*np.mean([r['old'] for r in R])
if __name__=='__main__':
    pa={t:[r for s in('lab','qdat') for r in pos(s,t,lambda r:half(r)==0)] for t in('sub','ins')}; pb={t:pos('unl',t)+[r for s in('lab','qdat') for r in pos(s,t,lambda r:half(r)==1)] for t in('sub','ins')}; ps={t:pos('st2',t) for t in('sub','ins')}
    print('chosen on:',{k:len(v) for k,v in A.items()},{t:len(v) for t,v in pa.items()},'\nchecked on:',{k:len(v) for k,v in B.items()},{t:len(v) for t,v in pb.items()},'studio',{t:len(v) for t,v in ps.items()})
    print('%-6s'%'old',' '.join(f'{k} {old(v):.2f}%' for k,v in A.items()),'| caught phone sub %.0f ins %.0f'%tuple(100*np.mean([r['old'] or r['st']!='ok' for r in pa[t]]) for t in('sub','ins')),'  ||  ',' '.join(f'{k} {old(v):.2f}%' for k,v in B.items()),'| caught phone sub %.0f ins %.0f'%tuple(100*np.mean([r['old'] or r['st']!='ok' for r in pb[t]]) for t in('sub','ins')),'studio sub %.0f ins %.0f'%tuple(100*np.mean([r['old'] or r['st']!='ok' for r in ps[t]]) for t in('sub','ins')))
    for th in(6,7,8,9,10,11,12,13,14):
        print('%-6s'%th,' '.join(f'{k} {rate(v,th):.2f}%' for k,v in A.items()),'| caught phone sub %.0f ins %.0f'%(caught(pa['sub'],th),caught(pa['ins'],th)),'  ||  ',' '.join(f'{k} {rate(v,th):.2f}%' for k,v in B.items()),'| caught phone sub %.0f ins %.0f'%(caught(pb['sub'],th),caught(pb['ins'],th)),'studio sub %.0f ins %.0f'%(caught(ps['sub'],th),caught(ps['ins'],th)))
    for nm,R in(('right phone+students',A['phone right']+B['phone right']+A['students']+B['students']),('studio, both',A['studio']+B['studio 2'])):
        c=collections.Counter(r['s']+'→'+(r['o'] or '∅') for r in R if KEEP(r) and r['by']>9); print(nm,len(R),' '.join(f'{k}×{n}' for k,n in c.most_common(45)))
