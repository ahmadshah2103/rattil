# hidden n, bounce and doubled n of the 159 labelled students: present rule against the likelihood comparison
import json,numpy as np
from roc import load
from auc import auc
L=json.load(open('../qdat/labels.json')); SYM=['']+list('ءبتثجحخدذرزسشصضطظعغفقكلمنهويا')+['ۦ','ۥ','\u064E','\u064F','\u0650','\u06EA','ـ','ٲ','ڇ','ں','۾','ۜ','ؙ']; ID={s:i for i,s in enumerate(SYM)}
def table(name,good,bad,cur=None):
    good=np.array(good);bad=np.array(bad); s=f'{name:46s} AUC {auc(good,bad):.3f}'
    for f in(0,.01,.02,.05): th=np.sort(good)[::-1][min(len(good)-1,int(f*len(good)))]; s+=f' | {int(round(f*len(good)))}/{len(good)} right flagged → {np.sum(bad>th)}/{len(bad)} (>{th:.1f})'
    print(s)
def main():
    for nm in('qs','qt','qf'):
        R=load(nm+'-*.jsonl'); R=[r for r in R if not r.get('m')]; by={}
        for r in R: by.setdefault(int(r['L'][1:]),[]).append(r)
        print('==',{'qs':'one listening','qt':'10 ms later','qf':'full precision'}[nm])
        f=lambda n,s,w: next((r for r in by.get(n,[]) if r['s']==s and r['w']==w),None)
        b=[(n,f(n,'ڇ',7)) for n in range(159)]; b=[(n,r) for n,r in b if r]
        g=[r for n,r in b if L[n]['qalqalah']!=0]; w=[r for n,r in b if L[n]['qalqalah']==0]
        table('bounce: 1-p (now)',[1-r['p'] for r in g],[1-r['p'] for r in w]); table('bounce: likelihood of none',[r['del'] for r in g],[r['del'] for r in w])
        k=[(n,f(n,'ں',5)) for n in range(159)]; k=[(n,r) for n,r in k if r]; g=[r for n,r in k if L[n]['noon_mokhfah_len']!=0]; w=[r for n,r in k if L[n]['noon_mokhfah_len']==0]
        nn=lambda r:max(r['all'][ID['ن']],r['all'][ID['م']],r['del'],r['all'][ID['۾']])
        table('hidden n: 1-p (now)',[1-r['p'] for r in g],[1-r['p'] for r in w]); table('hidden n: likelihood of n, m or none',[nn(r) for r in g],[nn(r) for r in w]); table('hidden n: likelihood of n',[r['all'][ID['ن']] for r in g],[r['all'][ID['ن']] for r in w])
    
if __name__=='__main__': main()
