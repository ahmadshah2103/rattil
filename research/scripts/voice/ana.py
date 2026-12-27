import json,glob,collections,itertools,random,sys
import numpy as np
R=[json.loads(l) for f in sorted(glob.glob('con?.jsonl')) for l in open(f)]
S=collections.defaultdict(list)
for r in R: S[r['set']].append(r)
def auc(a,b):
    a=np.asarray(a);b=np.asarray(b);o=np.argsort(np.concatenate([a,b]),kind='stable');rk=np.empty(len(o));rk[o]=np.arange(1,len(o)+1);return (rk[:len(a)].sum()-len(a)*(len(a)+1)/2)/len(a)/len(b)
q=lambda v:' '.join(f'{x:.2f}' for x in np.percentile(v,[10,50,90])) if len(v) else '-'
print({k:len(v) for k,v in S.items()})
for k,v in S.items():
    vo=sum(r['voiced'] for r in v); print(k,'pitch jumps per minute of voice: %.1f'%(sum(r['jumps'] for r in v)/(vo/6000)),'| range used (5-95%%), semitones: %s'%q([r['hi']-r['lo'] for r in v if r['voiced']>200]),'| pitch found in holds: %.0f %%'%(100*sum(h['voiced'] for r in v for h in r['holds'] if h['kind']=='madd')/max(1,sum(h['n'] for r in v for h in r['holds'] if h['kind']=='madd'))))
# b. melody
def vec(r): return np.array([x if x is not None else np.nan for w in r['words'] for x in (w or [None]*6)],float)
def sim(a,b):
    a,b=vec(a),vec(b)
    if len(a)!=len(b): return None
    m=~np.isnan(a)&~np.isnan(b)
    if m.sum()<18: return None
    x,y=a[m],b[m]; x=x-np.median(x); y=y-np.median(y)
    if x.std()<.3 or y.std()<.3: return None
    return float(np.corrcoef(x,y)[0,1]),float(np.sqrt(np.mean((x-y-np.mean(x-y))**2)))
by=collections.defaultdict(list)
for r in R:
    if r['ok'] and len(r['words'])>=3: by[r['v']].append(r)
pair=collections.defaultdict(list)
for v,rs in by.items():
    for a,b in itertools.combinations(rs,2):
        s=sim(a,b)
        if not s: continue
        if a['set']==b['set']=='pro': k='same reciter, two recordings' if a['who'].startswith('Husary') and b['who'].startswith('Husary') else 'two reciters'
        elif {a['set'],b['set']}=={'phone','pro'}: k='phone learner and reciter'
        elif a['set']==b['set']=='phone' and a['who'].split('#')[0]==b['who'].split('#')[0] and not a['who'].startswith('Unknown'): k='same learner twice'
        elif a['set']==b['set']=='phone': k='two phone learners'
        else: k='two students'
        pair[k].append(s)
# chance: different verses with the same number of words, same reciter
pros=[r for r in S['pro'] if r['ok'] and len(r['words'])>=3]; random.seed(1)
bylen=collections.defaultdict(list)
for r in pros: bylen[(r['who'],len(r['words']))].append(r)
for k,rs in bylen.items():
    for a,b in random.sample(list(itertools.combinations(rs,2)),min(40,len(rs)*(len(rs)-1)//2)):
        if a['v']!=b['v']:
            s=sim(a,b)
            if s: pair['chance: same reciter, other verse of equal length'].append(s)
print('\nmelody, 6 points a word, moved to the same middle:')
for k,v in sorted(pair.items(),key=lambda x:-np.median([s[0] for s in x[1]])): print(f"  {k:50s} {len(v):5d} pairs | likeness (correlation) {q([s[0] for s in v])} | apart by, semitones {q([s[1] for s in v])}")
# c. steadiness
def steady(h):
    a=np.array([x if x is not None else np.nan for x in h['q']],float); m=~np.isnan(a)
    if m.mean()<.8 or m.sum()<40: return None
    t=np.arange(len(a))[m]/100; y=a[m]
    if np.abs(np.diff(y)).max()>4: return None
    p=np.polyfit(t,y,1); d=y-np.polyval(p,t); e=np.array(h['e'])[m]; pe=np.polyfit(t,e,1); de=e-np.polyval(pe,t)
    # rough: fast changes only (above ~3 Hz), the shake
    k=15; sm=np.convolve(np.pad(y,k//2,mode='edge'),np.ones(k)/k,'valid')[:len(y)]; return dict(wobble=100*d.std(),slope=p[0],shake=100*(y-sm).std(),loud=de.std(),lslope=pe[0])
hold=collections.defaultdict(list)
for r in R:
    for h in r['holds']:
        if h['kind']=='madd' and h['q']:
            s=steady(h)
            if s: s['who']=r['who']; hold[r['set']].append(s)
print('\nlong vowels of 0.55 s or more:')
for m in ('wobble','shake','slope','loud','lslope'):
    P=[h[m] for h in hold['pro']]; print(f"  {m:7s}",' | '.join(f"{k} {len(v)}: {q([h[m] for h in v])}" for k,v in hold.items()),'| separates phone from pro: %.2f, students: %.2f'%(auc([h[m] for h in hold['phone']],P) if hold['phone'] else 0,auc([h[m] for h in hold['student']],P) if hold['student'] else 0))
# d. breath, e. evenness
print('\nlongest breath, s:',{k:q([max(b[1]-b[0] for b in r['breaths']) for r in v if r['breaths']]) for k,v in S.items()})
def cv(r):
    c=[h['counts'] for h in r['holds'] if h['rule']=='tabii']
    return np.std(c)/np.mean(c) if len(c)>=4 else None
E={k:[x for x in map(cv,v) if x is not None] for k,v in S.items()}
print('evenness of natural madds (spread / mean):',{k:(len(v),q(v)) for k,v in E.items()},'separates students from pro %.2f, phone %.2f'%(auc(E['student'],E['pro']) if E['student'] else 0,auc(E['phone'],E['pro']) if E['phone'] else 0))
