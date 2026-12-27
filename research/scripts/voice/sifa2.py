import json,collections,numpy as np
S='/work/'; R=json.load(open(S+'voice/sifa.json')); HV=set('خصضغطقظ')
L={}
for l in open(S+'voice/spots.jsonl'):
    e=json.loads(l); L[e['id']]=e
def auc(a,b):
    a=np.asarray(a,float);b=np.asarray(b,float); return float(np.mean((a[:,None]>b[None,:])+.5*(a[:,None]==b[None,:])))
pro=[r for r in R if r['set']=='pro' and r['heavy'] and (r['s'] in HV or r['s'] in 'رلا')]
print('professionals, heavy sounds called clearly light (< -3), by reciter:',{w:f"{sum(r['llr']<-3 for r in pro if r['who']==w)}/{sum(r['who']==w for r in pro)}" for w in {r['who'] for r in pro}})
print(' by sound + vowel:',{k:f"{sum(r['llr']<-3 for r in pro if r['s']+r['v']==k)}/{n}" for k,n in collections.Counter(r['s']+r['v'] for r in pro).most_common() if sum(r['llr']<-3 for r in pro if r['s']+r['v']==k)})
wrong=[r for r in pro if r['llr']<-3]
def word(r): e=L[r['id']]; return e['words'][e['phones'][r['i']][1]]
print(' words:',[(word(r),r['s'],round(r['llr'],1),r['who'][:6]) for r in wrong][:40])
# light letters flagged heavy by my own table (tanween on a heavy letter)
print('light letters on the "heavy" list:',[(word(r),r['s']) for r in R if r['set']=='pro' and r['heavy'] and r['s'] not in HV and r['s'] not in 'رلا'])
print('professionals, light sounds called clearly heavy:',[(word(r),r['s'],round(r['llr'],1),r['who'][:6]) for r in R if r['set']=='pro' and not r['heavy'] and r['llr']>3])
# do the learners' answers follow the sound? second formant of the vowel, same word, same sex
ph=[r for r in R if r['set']=='phone' and 'f2' in r and np.isfinite(r['f2'])]
for name,i in (('l of Allah',5),('long a of Allah',7),('r of ar-rahman',10),('long a of ar-rahman',15),('r of ar-rahim',18)):
    for sex in ('female','male'):
        Q=[r for r in ph if r['i']==i and r['sex']==sex]
        if len(Q)<15: continue
        f=np.array([r['f2'] for r in Q]);v=np.array([r['llr'] for r in Q]); rk=lambda x:np.argsort(np.argsort(x))
        lo=f[v<0];hi=f[v>0]; print(f"{name:20s} {sex:6s} n={len(Q):3d} second formant median {np.median(f):.0f} Hz (10-90 %: {np.percentile(f,10):.0f}-{np.percentile(f,90):.0f}) | rank correlation with 'heavy': {np.corrcoef(rk(f),rk(v))[0,1]:+.2f} | called light {len(lo)}: {np.median(lo) if len(lo) else 0:.0f} Hz, called heavy {len(hi)}: {np.median(hi) if len(hi) else 0:.0f} Hz")
# the same speaker says r of ar-rahman and r of ar-rahim
by=collections.defaultdict(dict)
for r in R:
    if r['set']=='phone' and r['i'] in (10,18): by[r['id']][r['i']]=r['llr']
a=np.array([(v[10],v[18]) for v in by.values() if len(v)==2]); print('both r of one person: light called in',np.mean(a<0,0).round(3),'both',np.mean((a<0).all(1)).round(3),'expected by chance',np.prod(np.mean(a<0,0)).round(3),'| below -3:',np.mean(a<-3,0).round(3),'both',np.mean((a<-3).all(1)).round(3))
P=[r for r in R if r['set']=='pro' and r['s']=='ا' and 'f2' in r and np.isfinite(r['f2'])]
h=[r['f2'] for r in P if r['heavy']]; l=[r['f2'] for r in P if not r['heavy']]; print('professionals, long a: second formant heavy %.0f Hz (n=%d), light %.0f Hz (n=%d), told apart by the formant alone: %.2f; by the output: %.2f'%(np.median(h),len(h),np.median(l),len(l),auc(l,h),auc([r['llr'] for r in P if r['heavy']],[r['llr'] for r in P if not r['heavy']])))
w=[r for r in P if r['heavy']]; print('  heavy long a called light:',[(round(r['f2']),round(r['llr'],1),word(r)) for r in w if r['llr']<-3]); print('  heavy long a called heavy, formant median: %.0f'%np.median([r['f2'] for r in w if r['llr']>0]))
