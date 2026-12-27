# three professional reciters never heard in training: how many right sounds are doubted at the limit set on phone recordings; and what one place costs
import sys,os,time; S='/work/'; sys.path.insert(0,S+'dec'); sys.argv=sys.argv[:1]; from model import *; torch.set_num_threads(1)
R=[r for r in json.load(open(D+'pack.json')) if r['set']=='hold']; H=[np.memmap(D+f'f/{p}.h',np.int8,'r').reshape(-1,192) for p in range(4)]; Q=[np.memmap(D+f'f/{p}.l',np.uint8,'r').reshape(-1,43) for p in range(4)]
Z=[]
for r in R:
    a=slice(r['o'],r['o']+r['T']); at=align(Q[r['p']][a],r['ids'])
    if at is not None: Z.append((*gather(H[r['p']][a],at),np.array(r['ids']),np.array(r['c'])))
for n in('b-0-1','c-0-1','e-0-2-long'):
    c=torch.load(D+f'm/{n}.pt'); m=Decide(c['size']).eval(); m.load_state_dict(c['m']); B=json.load(open(D+f'b/{n}.json')); t={k:np.sort([v for _,kk,v in B['neg'] if kk==k])[::-1] for k in('cons','vowel')}; t={k:v[int(.005*len(v))] for k,v in t.items()}; o={'cons':[],'vowel':[]}; t0=time.time(); N=0
    with torch.no_grad():
        for x,g,s,kd in Z:
            w=torch.log_softmax(m(torch.from_numpy(x)[None].float(),torch.from_numpy(g)[None].float(),torch.tensor([len(s)])),-1)[0].numpy(); r=np.arange(len(s)); own=w[r,s].copy(); w[r,s]=-99; w[:-1][kd[1:]>=2,NONE]=np.where(np.isin(kd[1:][kd[1:]>=2],(2,4)),-99,w[:-1][kd[1:]>=2,NONE]); w[-1,NONE]=-99; d=w.max(1)-own; N+=len(s)
            for k,q in(('cons',0),('vowel',1)): o[k]+=list(d[kd==q]>t[k])
    print(n,'doubted on professionals: letters',round(100*np.mean(o['cons']),2),'% of',len(o['cons']),'| vowels',round(100*np.mean(o['vowel']),2),'% of',len(o['vowel']),'| one core, for each sound',round(1000*(time.time()-t0)/N,3),'ms',flush=True)
