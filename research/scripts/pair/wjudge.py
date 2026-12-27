import json,glob,re,difflib,numpy as np
import sys
PRE=sys.argv[1]
S='/work/pipe/'
DI=re.compile('[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640]')
def bare(t): # only what both spellings share: no signs, no alif, no hamza seat
    t=t.replace('\u0670',''); t=DI.sub('',t); t=re.sub('[ٱأإآاءٰ]','',t); return t.replace('ى','ي').replace('ئ','ي').replace('ؤ','و').replace('ة','ه')
STR=re.compile('<[|][^|]*[|]>')
def load(k): return [(lambda r:[r[0],r[1],r[2],STR.sub('',r[3])])(json.loads(l)) for f in sorted(glob.glob(S+f'{PRE}-{k}-?.jsonl')) for l in open(f)]
def match(ws,t):
    a=[bare(w) for w in ws]; b=[bare(w) for w in t.split()]; b=[x for x in b if x]; ok=[False]*len(a)
    A=''.join(a); B=''.join(b); own=[i for i,w in enumerate(a) for _ in w]; hit=np.zeros(len(a)); 
    for x in difflib.SequenceMatcher(None,a,b,autojunk=False).get_matching_blocks():
        for k in range(x.size): ok[x.a+k]=True
    for x in difflib.SequenceMatcher(None,A,B,autojunk=False).get_matching_blocks():
        for k in range(x.size): hit[own[x.a+k]]+=1
    return ok,[hit[i]>=len(a[i]) if a[i] else True for i in range(len(a))]
for k in('whole','right'):
    r=load(k); 
    if not r: continue
    w=[match(ws,t) for _,ws,_,t in r]; n=sum(len(x[0]) for x in w)
    print(k,len(r),'recordings,',n,'right words; written as other words',n-sum(map(sum,(x[0] for x in w))),'or, spaces aside,',n-sum(map(sum,(x[1] for x in w))),'| recordings without any fault',sum(all(x[1]) for x in w))
r=load('cut')
if r:
    m=[match(ws,t) for _,ws,_,t in r]; ex=[bare(ws[w]) in [bare(z) for z in t.split()] for (_,ws,w,t) in r]
    print('cut',len(r),'| the missing word written anyway',sum(ex),'| neighbours wrong',sum(not all(x[1][i] for i in(w-1,w+1)) for x,(_,ws,w,t) in zip(m,r)))
    for (n,ws,w,t),e in list(zip(r,ex)): 
        if e: print('   ',n,' '.join(ws),'| without',ws[w],'|',t)
s={k:[1-difflib.SequenceMatcher(None,''.join(map(bare,ws)),''.join(map(bare,t.split())),autojunk=False).ratio() for _,ws,_,t in load(k)] for k in('right','wrong')}
if s['right'] and s['wrong']:
    a,b=np.array(s['right']),np.array(s['wrong']); print('told apart',round(float(np.mean([(y>a).mean()+.5*(y==a).mean() for y in b])),3),len(a),len(b))
c=[json.loads(l) for f in sorted(glob.glob(S+'c1-cut-?.jsonl')) for l in open(f)]; ix={n:w for n,_,w in json.load(open(S+'cut/index.json'))}
c=[x for x in c if x['kind']=='right']; g=sum(any(q['w']==ix[x['id'].split()[1]] for q in x['slips']) for x in c); nb=sum(any(abs(q['w']-ix[x['id'].split()[1]])<=1 for q in x['slips']) for x in c); far=sum(sum(abs(q['w']-ix[x['id'].split()[1]])>1 for q in x['slips']) for x in c)
print('ours, live, by heart:',len(c),'cut recordings | the missing word named',g,'| it or its neighbour',nb,'| alarms elsewhere',far)
