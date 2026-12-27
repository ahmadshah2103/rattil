import json,random,array,math,os
random.seed(31); D='/work/din/'
g={x[-4:] for x in json.load(open(D+'good.json')) if x.startswith('reta')}
V=[l.rstrip('\n').split('\t') for l in open(D+'voice-t.tsv') if l.split('\t')[0][-4:] in g]; N=[l.rstrip('\n').split('\t') for l in open(D+'noise-t.tsv')]
def rd(f):
    b=open(f,'rb').read()
    if f.endswith('.pcm'): a=array.array('h'); a.frombytes(b[:len(b)//2*2]); return [v/32768 for v in a]
    a=array.array('f'); a.frombytes(b[:len(b)//4*4]); return list(a)
rows=[]
for v in V: rows.append(['soft/'+v[0].split('/')[-1],v[1],v[2],v[3],float(v[4])-16,-66])
beh=[n for n in N if n[0].split('/')[1]=='near' and n[0].startswith(('music','noise'))]; soft=[n for n in N if n[0].startswith('vocal')]
def save(name,x): array.array('f',x).tofile(open(f'{D}premix/{name}.f32','wb')); return f'{D}premix/{name}.f32'
for i,v in enumerate(V):
    x=[s*10**(float(v[4])/20) for s in rd(v[1])]; n=random.choice(beh); y=rd(n[1])[:16000*25]; snr=(10,20)[i%2]; q=10**((float(n[4])-snr)/20); lead=16000
    z=[y[k%len(y)]*q+(x[k-lead] if lead<=k<lead+len(x) else 0) for k in range(lead+len(x)+32000)]
    rows.append([f'over{snr}/{v[0].split("/")[-1]}',save(f'over_{i}',z),v[2],v[3],0,-62,.3,.5])
    n=random.choice(soft); y=rd(n[1]); q=10**(float(n[4])/20); gap=random.choice((800,4800,12800)); z=[s*q for s in y]+[0]*gap+x
    rows.append([f'cough/{v[0].split("/")[-1]}',save(f'cough_{i}',z),v[2],v[3],0,-62])
VS=[(1,1),(1,2),(112,1),(114,1),(2,255),(103,1),(1,5),(36,1),(78,1),(108,1),(93,1),(67,1),(19,1),(20,1),(109,1),(110,2)]
T=[]
for f in sorted(os.listdir(D+'more')):
    a=rd(D+'more/'+f); n=1600; e=sorted(10*math.log10(sum(s*s for s in a[i:i+n:8])/200+1e-12) for i in range(0,len(a)-n,n)); s,k=random.choice(VS); T.append(['talk/near/'+f[:-4],D+'more/'+f,s,k,round(-24-e[int(len(e)*.9)],1),-62])
random.shuffle(T); T=T[:130]
J=lambda r:'\t'.join(map(str,r))+'\n'
open(D+'hard.tsv','w').write(''.join(map(J,rows))); open(D+'talk.tsv','w').write(''.join(map(J,T))); print(len(rows),len(T))
