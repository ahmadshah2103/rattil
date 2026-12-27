# the marked learners: heard and stored like the others, as part 4
import sys,json,csv,io,re,zipfile,numpy as np; S='/work/'; sys.path.insert(0,S+'dec'); D=S+'dec/'
import hear as H; P=np.load(D+'pca.npz'); mu,v,sd=P['mu'],P['v'],P['sd']; s=H.session()
z=zipfile.ZipFile(S+'more/ikhlas/z.zip'); R=list(csv.reader(io.StringIO(z.read('data/metadata.csv').decode('utf8'))))[1:]; o=[open(D+'f/4.h','wb'),open(D+'f/4.l','wb'),open(D+'f/4.jsonl','w')]
for f,t in R:
    m=re.search(r'ID(\d+)V(\d)(\w)',f); x=H.decode(z.read('data/'+f)); a=np.abs(x).max()
    if len(x)>16000*24 or a==0: continue
    lp,h=H.hear(s,x); q=np.clip(np.rint((h-mu)@v/sd*32),-127,127).astype(np.int8); l=np.clip(np.rint(-lp*12),0,255).astype(np.uint8); o[0].write(q.tobytes()); o[1].write(l.tobytes()); o[2].write(json.dumps({'src':'ikh','T':len(q),'who':m[1],'v':int(m[2]),'ok':m[3],'said':t,'q':[112,int(m[2]),0,-1]},ensure_ascii=False)+'\n')
