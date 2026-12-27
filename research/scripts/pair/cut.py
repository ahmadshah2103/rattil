# Phone recordings from which one word was cut out, as if the reciter had left it out. Nothing but the sound is changed.
import json,glob,numpy as np,os,sys
S='/work/'; O=S+'pipe/cut/'; os.makedirs(O,exist_ok=True)
W=json.load(open(S+'pipe/texts.json')); R=[json.loads(l) for f in sorted(glob.glob(S+'pipe/l2-reta-?.jsonl')) for l in open(f) if l.strip()]
out=[];rng=np.random.default_rng(5);seen=set()
for r in R:
    if r['kind']!='right' or r['n']<4: continue
    n=r['id'].split()[1]; ws=W[n]; P={p['w']:p for p in r['pairs']}
    c=[w for w in range(1,r['n']-1) if w in P and w+1 in P and w-1 in P and P[w]['om']<0 and P[w+1]['om']<0 and P[w+1]['a']-P[w]['a']>=10 and ws.count(ws[w])==1 and P[w]['a']>P[w-1]['a']]
    if not c: continue
    x=np.fromfile(S+f'ml/reta/pcm/{n}.pcm',dtype=np.int16).astype(np.float32); key=len(x),int(np.abs(x[:9999]).sum())
    if key in seen: continue
    seen.add(key); w=int(rng.choice(c)); a=int((P[w]['a']-20)*320); b=int((P[w+1]['a']-20)*320); k=160
    j=x[a-k:a+k]*np.linspace(1,0,2*k)+x[b-k:b+k]*np.linspace(0,1,2*k); y=np.concatenate([x[:a-k],j,x[b+k:]]); y.astype(np.int16).tofile(O+n+'.pcm'); out.append([n,ws,w])
json.dump(out,open(O+'index.json','w'),ensure_ascii=False); print(len(out),'recordings with a word cut out')
