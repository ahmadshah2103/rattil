# guess.py <models...>: the same planted mistakes, but the sound itself and two on either side are hidden. What is still found is found by knowing the text, not by hearing.
import sys,os; S='/work/'; sys.path.insert(0,S+'dec'); sys.argv,MODELS=[sys.argv[0]],sys.argv[1:]
from judge import *
for p in MODELS:
    c=torch.load(p); m=Decide(c['size']); m.load_state_dict(c['m']); m.eval(); n=os.path.basename(p)[:-3]; res=[]; o=np.argsort([len(j[4]) for j in JOB]); ok=nn_=0; K=9
    with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
        for i in range(0,len(o),48):
            J=[JOB[k] for k in o[i:i+48]]; x,g,k=batch([j[5] for j in J]); h=None
            for t in range(K):
                z=torch.zeros(x.shape[:2],dtype=torch.bool)
                for d in range(-2,3): z[:,[q for q in range(x.shape[1]) if (q-d)%K==t and 0<=q-d<x.shape[1]]]=True
                f=torch.log_softmax(m(x,g,k,z).float(),-1).numpy(); h=np.zeros_like(f) if h is None else h; h[:,t::K]=f[:,t::K]
            for j,q in zip(J,h):
                s=np.array(j[4]); r=np.arange(len(s)); z=q[:len(s)].copy(); own=z[r,s].copy()
                if not j[2]: ok+=(z.argmax(1)==s).sum(); nn_+=len(s)
                no=z[:,NONE].copy(); z[r,s]=-99; z[:,NONE]=-99; res.append((j,z.max(1)-own,no-own))
    print(n,'names the hidden sound:',round(100*ok/nn_,1),'%'); table('  only guessed',*lists(res))
