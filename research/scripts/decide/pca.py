import sys,time,numpy as np; S='/work/'; sys.path.insert(0,S+'dec'); sys.path.insert(0,S+'venv/lib/python3.12/site-packages')
import hear as H,net,pyarrow.parquet as pq
s=H.session(threads=4); X=[np.load(S+'dec/pca-reta.npy').astype(np.float32)]
f=pq.ParquetFile(net.R('greentechapps/user_recited_verses_full/resolve/main/data/train-00000-of-00008.parquet')); g=f.read_row_group(0); print(g.num_rows,[g[c][0].as_py() for c in g.column_names[1:]])
import collections
D=np.array(g['duration'].to_pylist()); print('seconds',np.percentile(D,[5,25,50,75,95])); print('cer',np.percentile([x for x in g['cer_nemo'].to_pylist() if x is not None],[5,50,90,99]),'complete',np.percentile([x for x in g['completeness'].to_pylist() if x is not None],[1,10,50]))
for r in g['audio'].to_pylist()[:60]:
    x=H.decode(r['bytes'])[:16000*20]; X.append(H.hear(s,x)[1][20:-20])
f=pq.ParquetFile(net.R('obadx/muaalem-annotated-v3/resolve/main/moshaf_9.0/train-00006-of-00007.parquet')); g=f.read_row_group(0); print(g.num_rows)
for i in (0,1,5,9): print({c:g[c][i].as_py() for c in g.column_names if c not in('audio','sifat')})
print('seconds',np.percentile(g['duration_seconds'].to_pylist(),[5,50,95]))
for r in g['audio'].to_pylist()[:60]:
    x=H.decode(r['bytes'])[:16000*20]; X.append(H.hear(s,x)[1][20:-20])
print([len(x) for x in X[:1]],sum(len(x) for x in X[1:61]),sum(len(x) for x in X[61:])); X=np.concatenate(X); mu=X.mean(0); C=np.cov((X-mu).T); w,v=np.linalg.eigh(C); w=w[::-1]; v=v[:,::-1]; print('kept by 64/128/192/256 of 512:',[round(float(w[:k].sum()/w.sum()),3) for k in(64,128,192,256)])
np.savez(S+'dec/pca.npz',mu=mu.astype(np.float32),v=v[:,:192].astype(np.float32),sd=np.sqrt(w[:192]).astype(np.float32))
