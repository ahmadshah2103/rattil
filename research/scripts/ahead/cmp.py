import sys; sys.argv=['x']; sys.path.insert(0,'/work/ahead2')
import numpy as np; from fit import load,feats,C
X,Y,D=load('te'); G=feats(X,Y,2); o=Y>=0
for n,f in(('taught with EveryAyah','../ahead/w2.npy'),('taught with open recordings','w2.npy')):
    w=np.load(f); z=G@w[:,:384].T+w[:,384]; p=z.argmax(1); m=o&(Y==1); v=o&(Y>=2)&(Y<=4); e=D<4
    print(n,'| right',round(float((p[o]==Y[o]).mean()),4),'| hum known',round(float((p[m]==1).mean()),3),'| vowel taken for a hum',round(float((p[v]==1).mean()),4),'| in the last 80 ms: hum known',round(float((p[m&e]==1).mean()),3),'vowel for hum',round(float((p[v&e]==1).mean()),3))
