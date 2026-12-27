# get3.py meta <moshaf>: where each segment is.   get3.py learn <moshaf> <n>: segments of one verse each, with their words, from one piece of the file.
# get3.py open <moshaf>: the verses that open surahs with letters.      Source: obadx/muaalem-annotated-v3 (MIT)
import sys,json,time,numpy as np; S='/work/'; sys.path.insert(0,S+'dec')
import net,hear as H,pyarrow.parquet as pq
what,m=sys.argv[1:3]; N={'0.0':7,'0.1':10,'0.3':9,'1.0':7,'11.0':6,'12.0':8,'19.0':8,'2.0':12,'2.1':8,'22.0':7,'24.0':7,'25.0':5,'26.0':8,'26.1':8,'27.0':7,'28.0':8,'29.0':7,'3.0':6,'4.0':7,'5.0':7,'6.0':10,'7.0':7,'8.0':8,'9.0':7,'13.0':8,'30.0':7}; n=N[m]
url=lambda i:f'obadx/muaalem-annotated-v3/resolve/main/moshaf_{m}/train-{i:05d}-of-{n:05d}.parquet'
COL=['segment_index','sura_or_aya_index','duration_seconds','timestamp_seconds','has_quran','has_istiaatha','has_bismillah','has_sadaka','start_span','end_span','uthmani','match_ratio']; t0=time.time()
def again(f):
    for k in range(4):
        try: return f()
        except Exception as e:
            if k==3: raise
            time.sleep(2+3*k)
def keep(rows,audio,name):
    with open(S+f'open/more/{name}.jsonl','a') as o, open(S+f'open/more/{name}.pcm','ab') as b:
        for j,r in rows:
            x=H.decode(audio[j]['bytes'].as_py()); r['o']=b.tell()//2; r['n']=len(x); b.write(np.clip(np.rint(np.asarray(x)*32767),-32768,32767).astype('<i2').tobytes()); r['m']=m; o.write(json.dumps(r,ensure_ascii=False,default=str)+'\n')
one=lambda r:r['has_quran'] and r['start_span'] and not(r['has_bismillah'] or r['has_istiaatha'] or r['has_sadaka']) and r['match_ratio']>=.95 and r['start_span']['aya_idx']==r['end_span']['aya_idx']
if what=='meta':
    for i in range(n):
        f=pq.ParquetFile(net.R(url(i)),pre_buffer=True); g=[f.metadata.row_group(k) for k in range(f.num_row_groups)]
        print(m,i,f.num_row_groups,[x.num_rows for x in g][:4],[round(x.total_byte_size/1e6) for x in g][:4],again(lambda:f.read_row_group(0,columns=COL[:2])).to_pylist()[0],round(time.time()-t0,1),flush=True)
elif what=='learn':
    want=int(sys.argv[3]); k=sum(map(ord,m))*7+3; rng=np.random.default_rng(k); got=0; tries=0
    while got<want and tries<4:
        i=(k+tries)%n; tries+=1; f=pq.ParquetFile(net.R(url(i)),pre_buffer=True); g=(k*3+tries)%f.num_row_groups; t=again(lambda:f.read_row_group(g,columns=COL+['audio'])); R=t.select(COL).to_pylist()
        ok=[j for j,r in enumerate(R) if one(r) and 2.5<=r['duration_seconds']<=22]; ok=list(rng.permutation(ok))[:want-got]; keep([(int(j),R[int(j)]) for j in ok],t['audio'],'learn_'+m); got+=len(ok)
    print('learn',m,got,'surahs',sorted({r['sura_or_aya_index'] for r in map(json.loads,open(S+f'open/more/learn_{m}.jsonl'))},key=int),round(time.time()-t0),'s',flush=True)
else:
    O={2,3,7,10,11,12,13,14,15,19,20,26,27,28,29,30,31,32,36,38,40,41,42,43,44,45,46,50,68}; got=0
    for i in range(n):
        f=pq.ParquetFile(net.R(url(i)),pre_buffer=True)
        for g in range(f.num_row_groups):
            c=f.metadata.row_group(g); R=again(lambda:f.read_row_group(g,columns=COL)).to_pylist(); hit=[(j,r) for j,r in enumerate(R) if int(r['sura_or_aya_index']) in O and r['has_quran'] and r['start_span'] and r['start_span']['aya_idx']==1 and r['start_span']['uthmani']==0 and not r['has_bismillah']]
            if not hit: continue
            a=again(lambda:f.read_row_group(g,columns=['audio']))['audio']; keep(hit,a,'open_'+m); got+=len(hit)
        print('open',m,i,got,round(time.time()-t0),'s',flush=True)
