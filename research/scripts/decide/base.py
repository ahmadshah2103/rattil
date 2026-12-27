# the starting points of the second series, on the same two halves of people as tune.py
import sys; S='/work/'; sys.path.insert(0,S+'dec'); sys.argv=sys.argv[:1]
import real; from real import *
W=sorted({j[0] for j in JOB},key=int); f=dict(zip(np.random.default_rng(5).permutation(W),[i%2 for i in range(len(W))])); A=list(JOB); o={}
for n in ['ours','a-0-1','b-0-1','c-0-1','d-0-1','e-0-2-long']:
    r=[]
    for fold in(0,1):
        real.JOB=[j for j in A if f[j[0]]==fold]
        if n=='ours': r.append(ev(ours()))
        else: c=torch.load(D+f'm/{n}.pt'); m=Decide(c['size']); m.load_state_dict(c['m']); r.append(ev(model(m)))
    o[n]={k:[float(np.mean([x[k][i] for x in r])) for i in(2,3,4)] for k in r[0]}; print(n,{k:[round(v[0],3),round(v[1]),round(v[2])] for k,v in o[n].items()},flush=True)
json.dump(o,open(D+'base.json','w'))
