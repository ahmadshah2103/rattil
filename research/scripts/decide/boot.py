# boot.py: all sizes and amounts once more, with how sure each number is (recordings drawn again 1000 times)
import sys,os,glob; S='/work/'; sys.path.insert(0,S+'dec'); part=sys.argv[1]; sys.argv=[sys.argv[0]]
from judge import *
def flat(out):
    r={'neg':[],'pos':[],'rec':{}}
    for j,a,b in out:
        id,L,m,ref,s,_=j
        for i,q in (enumerate(ref) if not m else [ref]):
            if q['kind'] not in('cons','vowel'): continue
            v=float(max(a[i],b[i] if q['nk'] not in('','bounce','long') else -99))
            if m: r['pos'].append((id,q['kind'],v))
            else:
                if L=='correct': r['neg'].append((id,q['kind'],v))
                r['rec'][id]=(L,max(r['rec'].get(id,('',-99))[1],v))
    return r
if part=='ref':
    for n,f in(('ours','o'),('Tilawa','t')):
        r={'neg':[],'pos':[],'rec':{}}; ids={j[0] for j in JOB}
        for q in A:
            if q['id'] not in ids or q['kind'] not in('cons','vowel') or (f=='t' and 'ts' not in q): continue
            v=(q['by'] if us(q) else -60) if f=='o' else max(q['ts'],q['td'] if q['nk'] not in('','bounce','long') else -60)
            if q['m']: q['L']=='correct' and r['pos'].append((q['id'],q['kind'],v))
            else:
                if q['L']=='correct': r['neg'].append((q['id'],q['kind'],v))
                r['rec'][q['id']]=(q['L'],max(r['rec'].get(q['id'],('',-99))[1],v))
        json.dump(r,open(D+f'b/{n}.json','w'))
else:
    for p in part.split(','): 
        c=torch.load(D+f'm/{p}.pt'); m=Decide(c['size']); m.load_state_dict(c['m']); json.dump({**flat(score(m)),'val':c['val'],'par':c['par'],'tok':c['tok'],'hours':c['hours']},open(D+f'b/{p}.json','w')); print(p,flush=True)
