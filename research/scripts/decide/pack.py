# Puts the parts together: texts to sounds, first alignment, and out go recordings whose text does not fit
import json,glob,subprocess,ctypes,collections,numpy as np; S='/work/'; D=S+'dec/'
L=ctypes.CDLL(D+'align.so'); rows=[]
for p in range(4):
    o=0; n=np.memmap(D+f'f/{p}.l',np.uint8,'r').size//43
    for l in open(D+f'f/{p}.jsonl'):
        try: r=json.loads(l)
        except Exception: break
        if o+r['T']>n: break
        r['p']=p; r['o']=o; o+=r['T']; rows.append(r)
open(D+'need.txt','w').write('\n'.join(sorted({' '.join(map(str,r['q'])) for r in rows}))); print(len(rows),subprocess.run(['node','--no-warnings',D+'phones.ts',D+'need.txt',D+'phones.json'],capture_output=True,text=True).stdout.strip())
PH=json.load(open(D+'phones.json')); LP=[np.memmap(D+f'f/{p}.l',np.uint8,'r').reshape(-1,43) if p<4 else None for p in range(4)]
bad={r[6] for r in json.load(open(S+'ml/reta/index.json')) if r[5] in('correct','in_correct')}
def dist(a,b):
    d=np.arange(len(b)+1)
    for i,x in enumerate(a):
        e=np.minimum(d[1:]+1,d[:-1]+(np.asarray(b)!=x)); f=np.empty(len(b)+1,int); f[0]=i+1; m=i+1
        for j in range(len(b)): m=min(m+1,int(e[j])); f[j+1]=m
        d=f
    return int(d[-1])
K=[];why=collections.Counter()
for r in rows:
    k=PH.get(' '.join(map(str,r['q']))); src=r['src'][:4]
    if not k or len(k['i'])<3 or len(k['i'])>240: why[src,'no text']+=1; continue
    q=np.array(LP[r['p']][r['o']:r['o']+r['T']]); g=q.argmin(1); g=g[np.r_[True,g[1:]!=g[:-1]]]; g=g[g>0]; g=g[np.r_[True,g[1:]!=g[:-1]]] if len(g) else g; ids=k['i']; e=dist(g.tolist(),ids)/len(ids); r['per']=round(e,3); r['ids']=ids; r['c']=k['c']
    if r['src']=='reta': r['set']='test' if r['L'] in('correct','in_correct') else 'none' if (r['who'] in bad or r['L']) else 'train'
    else: r['set']='hold' if r['src'].startswith('hold') else 'train'
    if r['set']=='train' and e>.35: why[src,'does not fit']+=1; continue
    K.append(r); why[src,r['set']]+=1
json.dump(K,open(D+'pack.json','w')); 
for a,b in sorted(why.items()): print(a,b)
for s in('reta','user','pro','hold'):
    z=[r for r in K if r['src'].startswith(s) and r['set'] in('train','hold')]; print(s,len(z),'recordings',round(sum(r['T'] for r in z)/180000,1),'h',sum(len(r['ids']) for r in z),'sounds; difference to the text, middle and 90 %',np.percentile([r['per'] for r in z],[50,90]) if z else '')
