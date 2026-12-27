import json,glob,collections
N=[(8,13)]; rows=lambda n:{r['name']:r for f in glob.glob(f'out/{n}-?.jsonl') for r in map(json.loads,open(f))}
a,b=rows('old'),rows('new'); ks=[k for k in a if k in b]; op={x['name'] for x in json.load(open('open.json'))}
for name,l in(('hum after hum',[k for k in ks if k not in op]),('openings',[k for k in ks if k in op])):
    print(name,len(l))
    for t,R in(('old',a),('new',b)):
        H=[(k,h) for k in l for h in R[k]['holds'] if name!='openings' or h['w']<=1]; v=collections.Counter(h['verdict'] for _,h in H); nas=[(k,h) for k,h in H if h['rule'] in('ghunnah','ikhfa','iqlab','idgham_ghunnah','idgham_shafawi','ikhfa_shafawi','lazim')]; live=[h for _,h in nas if h['live']]
        print('  ',t,'heard',sum(R[k]['fit']>=.45 for k in l),'| holds',len(H),dict(v),'| words not right',sum(h['st']!='ok' for _,h in H),'| hums and long: never shown going on',sum(not(h['live'] and h['live']['openMax']>0) for _,h in nas),'of',len(nas),'| shown over a count too long',sum(h['openMax']>h['counts']+1 for h in [dict(openMax=x['live']['openMax'],counts=x['counts']) for x in live]))
        if t=='new': print('     not ok:',[(k,h['rule'],h['target'],h['counts'],h['verdict']) for k,h in H if h['verdict']!='ok'][:14])
