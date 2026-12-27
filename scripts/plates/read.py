# Reads the pages of the print: every painted path, with its colour and its place.
import sys,pickle,time,concurrent.futures as cf
import pikepdf
from where import PAGES,WORK
def mul(a,b): return [a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5]]
def ap(m,x,y): return (m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5])
def paths(obj,res,m,out,depth=0):
    """Every painted path: its colour, its shapes, its place in the drawing order."""
    st=[]; cur=[]; p=[]; fill=None
    for o in pikepdf.parse_content_stream(obj):
        k=str(o.operator); a=o.operands
        if k=='q': st.append((m,fill))
        elif k=='Q': m,fill=st.pop()
        elif k=='cm': m=mul([float(x) for x in a],m)
        elif k in('m','l','c','v','y'):
            v=[float(x) for x in a]; pt=[ap(m,v[i],v[i+1]) for i in range(0,len(v),2)]
            if k=='m': cur=[('m',pt)]; p.append(cur)
            else: cur.append((k,pt))
        elif k=='re': p.append([('re',[])])
        elif k in('g','rg','k','sc','scn'): fill=(k,)+tuple(round(float(x),3) if not isinstance(x,pikepdf.Name) else str(x) for x in a)
        elif k in('f','F','f*','B','b','b*','B*','S','s','n'):
            if k!='n' and p: out.append((depth,k,fill,p))
            p=[]
        elif k=='Do':
            x=res['/XObject'][str(a[0])]
            if x.get('/Subtype')=='/Form':
                mm=[float(t) for t in x['/Matrix']] if '/Matrix' in x else [1,0,0,1,0,0]
                paths(x,x.get('/Resources',res),mul(mm,m),out,depth+1)
def page(n):
    pdf=pikepdf.open(f'{PAGES}{n:03d}___Hafs39__DM.ai'); pg=pdf.pages[0]; out=[]; paths(pg,pg.Resources,[1,0,0,1,0,0],out); return n,out
def work(n):
    n,o=page(n); r=[]
    for d,k,f,p in o:
        q=[]
        for c in p:
            if c[0][0]=='re' : q.append(('re',[])); continue
            q.append((''.join(k for k,_ in c),[t for _,pt in c for xy in pt for t in xy]))
        r.append((d,k,f,q))
    return n,r
if __name__=='__main__':
    a,b=int(sys.argv[1]),int(sys.argv[2]); t=time.time()
    with cf.ProcessPoolExecutor(4) as ex: R=dict(ex.map(work,range(a,b),chunksize=4))
    pickle.dump(R,open(f'{WORK}raw{a}.pkl','wb')); print(len(R),round(time.time()-t),'s')
