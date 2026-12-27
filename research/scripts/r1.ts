import { clips, open } from './retalab.ts';
import { judge } from '/rattil/src/lib/engine/judge.ts';
const t:Record<string,Record<string,number>>={};const kinds:Record<string,Map<string,number>>={correct:new Map(),in_correct:new Map()};let shown=0;
for(const c of clips){const L=c[5];if(!L)continue;const {post,x,ws}=open(c);const r=judge(ws,post,x);const q=t[L]??={n:0,clean:0,letter:0,changed:0,missed:0,extra:0,fitLow:0,hold:0};q.n++;
 const ch=r.words.filter(w=>w.status==='changed').length,mi=r.words.filter(w=>w.status==='missed'||w.status==='unsaid').length,le=r.words.flatMap(w=>w.letters.filter(l=>l.kind!=='bounce'&&l.kind!=='nasal'));
 if(ch)q.changed++;if(mi)q.missed++;if(le.length)q.letter++;if(r.extra.length)q.extra++;if(r.fit<0.6)q.fitLow++;if(r.words.some(w=>w.holds.some(h=>h.verdict!=='ok')))q.hold++;
 if(!ch&&!mi&&!le.length)q.clean++;
 const k=kinds[L];if(k)for(const w of r.words)for(const l of w.letters)if(l.kind!=='bounce'&&l.kind!=='nasal'){const s=ws[w.w].text+' '+l.expected+'→'+(l.heard||'∅');k.set(s,(k.get(s)??0)+1);}
}
console.table(t);for(const [k,m] of Object.entries(kinds))console.log(k,[...m].sort((a,b)=>b[1]-a[1]).slice(0,60).map(([a,n])=>a+'×'+n).join('  '));
