# clip level: does the app object to what listeners called wrong, and leave alone what they called right?
import numpy as np,sys,collections
from roc import load
def key(r): return (r['id'],r['bp'],r['i'],r['s'],r.get('m',0),r['was'])
def pack(prefix,sets=('reta',)): 
    return {s:load(f'{prefix}-{s}-*.jsonl') for s in sets}
def auc(a,b): a=np.array(a);b=np.array(b); return (np.sum(b[:,None]>a[None])+.5*np.sum(b[:,None]==a[None]))/(len(a)*len(b))
def clip(R,sc):
    d={}
    for r in R:
        if r.get('m') or r['kind'] not in('cons','vowel'): continue
        k=(r['id'],r['L']); d[k]=max(d.get(k,-99),sc(r))
    return d
def show(name,d):
    a=[v for (i,l),v in d.items() if l=='correct']; b=[v for (i,l),v in d.items() if l=='in_correct']
    s=f"{name:34s} AUC {auc(a,b):.3f} "
    for f in(.1,.2,.3): th=np.quantile(a,1-f); s+=f"| right flagged {100*f:.0f}% → wrong caught {100*np.mean(np.array(b)>th):.0f}% (>{th:.1f}) "
    print(s)
if __name__=='__main__':
    S=load('s-reta-*.jsonl'); T={key(r):r for r in load('t-reta-*.jsonl')}; F=load('f-reta-*.jsonl')
    old=lambda r:max(-np.log(max(r['p'],1e-4)), 0)
    show('now: best frame of the sound',clip(S,old)); show('new: likelihood, one listening',clip(S,lambda r:max(r['sub'],r['del']))); show('new, full precision',clip(F,lambda r:max(r['sub'],r['del'])))
    def two(r):
        o=T.get(key(r)); 
        if not o: return max(r['sub'],r['del'])
        return (max(r['sub'],r['del'])+max(o['sub'],o['del']))/2
    show('new, mean of two listenings',clip(S,two)); show('new, smaller of two',clip(S,lambda r:min(max(r['sub'],r['del']),max(T[key(r)]['sub'],T[key(r)]['del'])) if key(r) in T else max(r['sub'],r['del'])))
