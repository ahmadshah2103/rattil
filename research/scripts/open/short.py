# The shortest verses, one or two words, by the three held-out professionals: a list for noise/rig.ts
import json,os,random
S='/work/'; random.seed(5); os.makedirs(S+'open/short',exist_ok=True); V=[v for v in json.load(open(S+'open/test/verses.json')) if v[3]<=2 and len(v[4])==1]; one=[v for v in V if v[3]==1]; two=random.sample([v for v in V if v[3]==2],110-len(one)); L=[]
for m,s,a,n,ps in one+two:
    f=f'{S}open/short/{m}-{s:03d}{a:03d}.pcm'; h=open(f'{S}open/test/{m}.pcm','rb'); h.seek(ps[0][1]*2); open(f,'wb').write(h.read(ps[0][2]*2)); L.append(f'pro/near/{m}-{s:03d}{a:03d}\t{f}\t{s}\t{a}\t0\t-62\n')
open(S+'din/short5.tsv','w').writelines(L); print(len(one),'of one word,',len(two),'of two')
