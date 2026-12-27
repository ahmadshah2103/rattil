import json,glob,re,difflib,numpy as np
S='/work/pipe/'; src=open(S+'wjudge.py',encoding='utf8').read(); ns={}; exec(src[src.index('DI='):src.index('def load')],{'re':re},ns); D=ns['DI']
def bare(t): t=t.replace('\u0670',''); t=D.sub('',t); t=re.sub('[ٱأإآاءٰ]','',t); return t.replace('ى','ي').replace('ئ','ي').replace('ؤ','و').replace('ة','ه')
ST=re.compile('<[|][^|]*[|]>'); ld=lambda p:[json.loads(l) for f in sorted(glob.glob(S+p)) for l in open(f)]
sc=lambda p:{r[0]:1-difflib.SequenceMatcher(None,''.join(map(bare,r[1])),''.join(map(bare,ST.sub('',r[3]).split())),autojunk=False).ratio() for r in ld(p)}
A=[r for r in ld('../ml/t7/reta-*.jsonl') if r['kind'] in('cons','vowel') and not r['m']]; us=lambda r: bool(r['o']) or r['nk'] not in('','bounce','long'); o={}
for r in A: k=r['id'][1:].zfill(4); o[k]=max(o.get(k,-60),r['by'] if us(r) else -60)
F={}
for r in ld('fd-?.jsonl'):
    if not r['m']: F[r['id']]=max(F.get(r['id'],-60),r['s'])
M={'whisper-small-quran':'w','ayata':'y','quran-s2t-v3':'z','FastConformer, written':'f'}; R={k:(sc(f'{v}-right-?.jsonl'),sc(f'{v}-wrong-?.jsonl')) for k,v in M.items()}
a=set(R['ayata'][0]);b=set(R['ayata'][1])
for r,w in R.values(): a&=set(r); b&=set(w)
a={i for i in a if i in o and i in F}; b={i for i in b if i in o and i in F}; auc=lambda x,y: np.mean([(np.array(y)<v).mean()+.5*(np.array(y)==v).mean() for v in x]); print(len(a),'correct',len(b),'wrong, the same for all')
for k,(r,w) in R.items(): print(k,round(auc([w[i] for i in b],[r[i] for i in a]),3))
print('ours',round(auc([o[i] for i in b],[o[i] for i in a]),3),'| FastConformer, asked',round(auc([F[i] for i in b],[F[i] for i in a]),3))
