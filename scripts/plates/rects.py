# Plain rectangles of all pages, which the reader of shapes leaves out.
import sys,pickle,collections,concurrent.futures as cf
import pikepdf
from read import mul,ap
from where import PAGES,WORK
def walk(obj,res,m,out,depth=0):
    st=[]; fill=stroke=None; lw=1; r=[]; line=[]
    for o in pikepdf.parse_content_stream(obj):
        k=str(o.operator); a=o.operands
        if k=='q': st.append((m,fill,stroke,lw))
        elif k=='Q': m,fill,stroke,lw=st.pop()
        elif k=='cm': m=mul([float(x) for x in a],m)
        elif k=='w': lw=float(a[0])
        elif k in('g','rg','k','sc','scn'): fill=(k,)+tuple(str(x) for x in a)
        elif k in('G','RG','K','SC','SCN'): stroke=(k,)+tuple(str(x) for x in a)
        elif k=='re': x,y,w,h=map(float,a); r.append((ap(m,x,y),ap(m,x+w,y+h)))
        elif k in('m','l'): line.append(ap(m,*map(float,a)))
        elif k in('f','F','f*','B','b','b*','B*'):
            out+=[(depth,'fill',fill,p,q) for p,q in r]; r=[]; line=[]
        elif k in('S','s'):
            out+=[(depth,'stroke',stroke,p,q) for p,q in r]
            if len(line)==2: out.append((depth,'line %.2f'%lw,stroke,line[0],line[1]))
            r=[]; line=[]
        elif k in('n','W'):
            if k=='n': r=[]; line=[]
        elif k=='Do':
            x=res['/XObject'][str(a[0])]
            if x.get('/Subtype')=='/Form': walk(x,x.get('/Resources',res),mul([float(t) for t in x['/Matrix']] if '/Matrix' in x else [1,0,0,1,0,0],m),out,depth+1)
def page(n):
    pdf=pikepdf.open(f'{PAGES}{n:03d}___Hafs39__DM.ai'); pg=pdf.pages[0]; out=[]; walk(pg,pg.Resources,[1,0,0,1,0,0],out); return n,out
if __name__=='__main__':
    W=range(1,605); R={}
    with cf.ProcessPoolExecutor(4) as ex:
        for n,o in ex.map(page,W,chunksize=4): R[n]=o
    c=collections.Counter()
    for n,o in R.items():
        l=92.0 if n%2==0 else 45.6
        for d,k,f,p,q in o:
            x0,x1=sorted((p[0],q[0])); y0,y1=sorted((p[1],q[1])); inside=x0>l-3 and x1<l+248 and 70<y0 and y1<475
            if inside: c[k,str(f)[:40],round(y1-y0,1)<1.5]+=1
    print(c); pickle.dump(R,open(WORK+'rects.pkl','wb'))
