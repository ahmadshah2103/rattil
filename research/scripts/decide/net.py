import io,time,urllib.request
class R(io.RawIOBase):
    def __init__(s,u):
        s.u='https://huggingface.co/datasets/'+u; s.p=0
        for t in range(9):
            try: s.n=int(urllib.request.urlopen(urllib.request.Request(s.u,method='HEAD'),timeout=60).headers['Content-Length']); return
            except Exception as e: err=e; time.sleep(min(90,5*2**t))
        raise err
    def seekable(s): return True
    def readable(s): return True
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.n+o; return s.p
    def tell(s): return s.p
    def read(s,k=-1):
        if k<0: k=s.n-s.p
        if k==0: return b''
        for t in range(9):
            try:
                b=urllib.request.urlopen(urllib.request.Request(s.u,headers={'Range':f'bytes={s.p}-{s.p+k-1}'}),timeout=120).read()
                if len(b)==min(k,s.n-s.p): s.p+=len(b); return b
            except Exception as e: err=e
            time.sleep(min(90,3*2**t))
        raise err
    def readinto(s,b): d=s.read(len(b)); b[:len(d)]=d; return len(d)
