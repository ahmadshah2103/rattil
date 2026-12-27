# Takes some recordings out of a large parquet file on a server, without loading all of it: ranged.py <url> <groups> <per group> <prefix> <out>
import sys,io,subprocess,urllib.request
import pyarrow.parquet as pq
class Far(io.RawIOBase):
    def __init__(s,u):
        s.u=u; s.at=0; r=urllib.request.urlopen(urllib.request.Request(u,headers={'Range':'bytes=0-0'}),timeout=30); s.n=int(r.headers['Content-Range'].split('/')[1])
    def readable(s): return True
    def seekable(s): return True
    def tell(s): return s.at
    def seek(s,o,w=0): s.at={0:o,1:s.at+o,2:s.n+o}[w]; return s.at
    def size(s): return s.n
    def read(s,n=-1):
        if n<0: n=s.n-s.at
        if n==0 or s.at>=s.n: return b''
        b=urllib.request.urlopen(urllib.request.Request(s.u,headers={'Range':f'bytes={s.at}-{min(s.n,s.at+n)-1}'}),timeout=60).read(); s.at+=len(b); return b
    def readinto(s,b): d=s.read(len(b)); b[:len(d)]=d; return len(d)
u,groups,per,prefix,out=sys.argv[1:6]
f=pq.ParquetFile(Far(u)); print(f.metadata.num_row_groups,'groups',f.metadata.num_rows,'rows',f.schema_arrow.names, f.metadata.row_group(0).total_byte_size//1000000,'MB each'); G=f.metadata.num_row_groups; k=0
for g in [int(i*G/int(groups)) for i in range(min(G,int(groups)))]:
    for r in f.read_row_group(g).to_pylist()[:int(per)]:
        a=next(v for v in r.values() if isinstance(v,dict) and 'bytes' in v)
        p=subprocess.run(['ffmpeg','-v','error','-i','pipe:0','-t','90','-ac','1','-ar','16000','-f','f32le','pipe:1'],input=a['bytes'],capture_output=True)
        name=str(a.get('path') or k).split('/')[-1].replace('.wav','')
        open(f'{out}/{prefix}_{g}_{name}.f32','wb').write(p.stdout); k+=1
print(k)
