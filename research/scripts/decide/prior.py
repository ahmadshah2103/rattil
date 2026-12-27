# prior.py <models...>: how far a model leans on what usually comes in the Quran. Each place is judged once as heard and once with its own sound hidden; the second is what it would have guessed.
import sys,os; S='/work/'; sys.path.insert(0,S+'dec'); sys.argv,MODELS=[sys.argv[0]],sys.argv[1:]
from judge import *
for p in MODELS:
    c=torch.load(p); m=Decide(c['size']); m.load_state_dict(c['m']); m.eval(); n=os.path.basename(p)[:-3]; res={l:[] for l in(0,.5,1)}; o=np.argsort([len(j[4]) for j in JOB]); g_ok=g_n=0
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
        for i in range(0,len(o),48):
            J=[JOB[k] for k in o[i:i+48]]; x,g,k=batch([j[5] for j in J]); f=torch.log_softmax(m(x,g,k).float(),-1).numpy(); h=np.zeros_like(f)
            for t in range(4): z=torch.zeros(x.shape[:2],dtype=torch.bool); z[:,t::4]=True; h[:,t::4]=torch.log_softmax(m(x,g,k,z).float(),-1).numpy()[:,t::4]
            for j,w,q in zip(J,f,h):
                s=np.array(j[4]); r=np.arange(len(s)); w=w[:len(s)]; q=q[:len(s)]
                if not j[2]: g_ok+=(q.argmax(1)==s).sum(); g_n+=len(s)
                for l in res:
                    z=w-l*q; own=z[r,s]; z=z.copy(); no=z[:,NONE].copy(); z[r,s]=-99; z[:,NONE]=-99
                    # only options the sound itself speaks for: at least 1 in 1000
                    z[w<np.log(1e-3)]=np.minimum(z,own[:,None]-1+0*z)[w<np.log(1e-3)]; res[l].append((j,z.max(1)-own,no-own))
    print(n,'guesses the sound without hearing it:',round(100*g_ok/g_n,1),'%')
    for l in res: table(f'  guess taken away {l:g}',*lists(res[l]))
