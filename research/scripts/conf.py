import json,glob,numpy as np,collections
from roc import load,score
import sys
R=[r for r in load('s-reta-*.jsonl') if not r.get('m') and r['kind'] in('cons','vowel') and r['st']=='ok']
for L in('correct','in_correct'):
    b=[r for r in R if r['L']==L]; cl=len(set(r['id'] for r in b))
    f=[r for r in b if score(r)>9]
    c=collections.Counter((r['s']+'→'+(r['v'] if r['sub']>=r['del'] else '∅')) for r in f); tot=collections.Counter(r['s'] for r in b)
    print(L,'clips',cl,'with a flag >9:',len(set(r['id'] for r in f)),'flags',len(f),' | '.join(f"{k} {n}/{tot[k[0]]}" for k,n in c.most_common(40)))
    w=collections.Counter((r['prev']+'['+r['s']+']'+r['next']+'→'+(r['v'] if r['sub']>=r['del'] else '∅')) for r in f); print('    ',' | '.join(f"{k} {n}" for k,n in w.most_common(40)))
