# heavy or light from the second formant of the vowel, relative to the speaker's own light a
import json,collections,sys,numpy as np
from scipy.signal import resample_poly
from scipy.linalg import solve_toeplitz
S='/work/'
L=[json.loads(l) for l in open(S+'voice/spots.jsonl')]; HV=set('خصضغطقظ')
def formants(y,female):
    # 0-5 kHz for men, 0-5.5 kHz for women, five formants
    y=resample_poly(y,11,16) if female else resample_poly(y,5,8); sr=11000 if female else 10000
    y=np.append(y[0],y[1:]-.97*y[:-1]); n=int(.025*sr); out=[]
    for a in range(0,len(y)-n+1,int(.005*sr)):
        w=y[a:a+n]*np.hamming(n); r=np.correlate(w,w,'full')[n-1:n+10]
        if r[0]<1e-7: continue
        try: c=solve_toeplitz(r[:10]*np.r_[1.0005,np.ones(9)],r[1:11])
        except Exception: continue
        z=np.roots(np.r_[1,-c]); z=z[z.imag>.01]; f=np.angle(z)*sr/2/np.pi; b=-np.log(np.abs(z))*sr/np.pi; f=np.sort(f[(b<600)&(f>250)])
        if len(f)>=2:
            g=f[(f>800)&(f<2600)]; k=f[f<1000]
            if len(k) and len(g[g>k[0]+150]): out.append(g[g>k[0]+150][0])
    return float(np.median(out)) if len(out)>=2 else np.nan
at=lambda f:(f+.5)*.02-.4
rows=[]
for e in L:
    pcm=np.fromfile(S+'ml/'+e['file'],np.int16)/32768; P=e['phones']; hv=set(e['heavy'])
    for i,p in enumerate(P):
        if p[2] not in('cons',) or i+1>=len(P) or P[i+1][0]!='َ': continue
        lng=i+2<len(P) and P[i+2][0]=='ا'
        # the vowel: from its first frame to the next sound
        t0=at(P[i+1][3]); t1=at(P[i+2][4])+.02 if lng else (at(P[i+2][3]) if i+2<len(P) else at(P[i+1][4])+.06)
        if t1-t0<.05: t1=t0+.05
        if lng: t0+=.04; t1=min(t1,t0+.2)
        f=formants(pcm[max(0,int(t0*16000)):int(t1*16000)],e['sex']=='female')
        kind='heavy' if (p[0] in HV or i in hv) else 'light'
        # emphatic neighbour after the vowel also darkens it: leave those out of the light ones
        nb=P[i+3][0] if lng and i+3<len(P) else (P[i+2][0] if i+2<len(P) else '')
        if kind=='light' and (nb in HV or nb=='ر' or p[0] in 'عحوي'): continue
        rows.append(dict(id=e['id'],set=e['set'],who=e['who'],sex=e['sex'],s=p[0],i=i,long=bool(lng),kind=kind,f2=f,w=e['words'][p[1]]))
rows=[r for r in rows if np.isfinite(r['f2'])]
def auc(a,b): a=np.asarray(a);b=np.asarray(b); return float(np.mean(a[:,None]>b[None,:]))
for lng in (True,False):
    Q=[r for r in rows if r['set']=='pro' and r['long']==lng]; h=[r['f2'] for r in Q if r['kind']=='heavy']; l=[r['f2'] for r in Q if r['kind']=='light']
    print('professionals,','long' if lng else 'short','a: heavy %.0f Hz (n=%d) light %.0f Hz (n=%d), told apart %.3f'%(np.median(h),len(h),np.median(l),len(l),auc(l,h)))
    ref={w:np.median([r['f2'] for r in Q if r['who']==w and r['kind']=='light']) for w in {r['who'] for r in Q}}
    H=np.array([r['f2']/ref[r['who']] for r in Q if r['kind']=='heavy']); G=np.array([r['f2']/ref[r['who']] for r in Q if r['kind']=='light'])
    print('   relative to the own light a: heavy',np.percentile(H,[5,50,95]).round(2),'light',np.percentile(G,[5,50,95]).round(2),'told apart %.3f'%auc(G,H),'|',{f'at {c}':(f'heavy called light {100*np.mean(H>c):.1f} %',f'light called heavy {100*np.mean(G<c):.1f} %') for c in (.8,.85,.9)})
    for s in 'رلقطصضخغ':
        v=[r['f2']/ref[r['who']] for r in Q if r['kind']=='heavy' and r['s']==s]
        if len(v)>=4: print('     ',s,len(v),np.percentile(v,[10,50,90]).round(2),end='')
    print()
json.dump(rows,open(S+'voice/form.json','w'))
# learners: the a after r of ar-rahman against the light a's of the same recording
by=collections.defaultdict(dict)
for r in rows:
    if r['set']=='phone': by[r['id']][r['i']]=r
for sex in ('female','male'):
    d=[]
    for v in by.values():
        lt=[v[i]['f2'] for i in (5,13) if i in v]
        if 10 in v and v[10]['sex']==sex and lt: d.append(v[10]['f2']/np.median(lt))
    d=np.array(d); print('learners',sex,len(d),': a after r / own light a, 10-90 %:',np.percentile(d,[10,25,50,75,90]).round(2),'| 0.9 or more (sounds light): %.0f %%'%(100*np.mean(d>=.9)))
