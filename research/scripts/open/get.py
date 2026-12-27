# get.py learn|test <moshaf>: recordings of professionals from obadx/muaalem-annotated-v3 (MIT)
import sys,json,os,time,numpy as np; S='/work/'; sys.path.insert(0,S+'dec')
import net,hear as H,pyarrow.parquet as pq
what,m=sys.argv[1:3]; N={'0.0':7,'0.1':10,'0.3':9,'1.0':7,'11.0':6,'12.0':8,'19.0':8,'2.0':12,'2.1':8,'22.0':7,'24.0':7,'25.0':5,'26.0':8,'26.1':8,'27.0':7,'28.0':8,'29.0':7,'3.0':6,'4.0':7,'5.0':7,'6.0':10,'7.0':7,'8.0':8,'9.0':7,'13.0':8,'30.0':7}; n=N[m]
url=lambda i:f'obadx/muaalem-annotated-v3/resolve/main/moshaf_{m}/train-{i:05d}-of-{n:05d}.parquet'
COL=['segment_index','sura_or_aya_index','duration_seconds','timestamp_seconds','has_quran','has_istiaatha','has_bismillah','has_sadaka','start_span','end_span','uthmani','match_ratio']
t0=time.time()
def again(f):
    for k in range(4):
        try: return f()
        except Exception as e:
            if k==3: raise
            time.sleep(2+3*k)
if what=='learn':
    k=sum(map(ord,m)); f=pq.ParquetFile(net.R(url(k%n)),pre_buffer=True); g=again(lambda:f.read_row_group(k%f.num_row_groups,columns=COL+['audio'])); rng=np.random.default_rng(k); got=0
    for i in rng.permutation(g.num_rows):
        r={c:g[c][int(i)].as_py() for c in COL}
        if not(3<=r['duration_seconds']<=20) or not r['has_quran'] or got>=7: continue
        x=H.decode(g['audio'][int(i)]['bytes'].as_py()); np.asarray(x,'f4').tofile(S+f'open/learn/pro_{m}_{int(i)}'); got+=1
    print('learn',m,got,round(time.time()-t0),'s',flush=True)
else:
    want={67,*range(78,115)}; done=0
    for i in range(n):
        f=pq.ParquetFile(net.R(url(i)),pre_buffer=True)
        for g in range(f.num_row_groups):
            t=again(lambda:f.read_row_group(g,columns=COL)); R=t.to_pylist()
            if not any(int(r['sura_or_aya_index']) in want for r in R): continue
            a=again(lambda:f.read_row_group(g,columns=['audio']))['audio']
            with open(S+f'open/test/{m}.jsonl','a') as o, open(S+f'open/test/{m}.pcm','ab') as b:
                for j,r in enumerate(R):
                    if int(r['sura_or_aya_index']) not in want: continue
                    x=H.decode(a[j]['bytes'].as_py()); r['o']=b.tell()//2; r['n']=len(x); b.write(np.clip(np.rint(np.asarray(x)*32767),-32768,32767).astype('<i2').tobytes()); r['m']=m; o.write(json.dumps(r,ensure_ascii=False,default=str)+'\n'); done+=1
            print('test',m,i,g,done,round(time.time()-t0),'s',flush=True)
