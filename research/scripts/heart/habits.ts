import { readFileSync, existsSync } from 'node:fs'; import { setQuran } from '/rattil/src/lib/quran.ts'; setQuran(JSON.parse(readFileSync('/rattil/public/data/quran.json','utf8'))); import { habits } from '/rattil/src/lib/habits.ts';
const set=process.argv[2]; const all:any[]=[0,1,2].flatMap(i=>existsSync(`notes-${set}-${i}.json`)?JSON.parse(readFileSync(`notes-${set}-${i}.json`,'utf8')):[]);
const R:any={},W:any={}; for(const e of all){for(const [r,[a,b]] of Object.entries(e.rules) as any){R[r]??=[0,0];R[r][0]+=b-a;R[r][1]+=b;} for(const [w,k,x,h] of e.letters){W[k+' '+x]=(W[k+' '+x]??0)+1;}}
console.log('rules off/asked',Object.entries(R).map(([r,[a,b]]:any)=>`${r} ${a}/${b}`).join('  ')); console.log('letters',Object.entries(W).sort((a:any,b:any)=>b[1]-a[1]).map(([k,n])=>k+'×'+n).join('  '));
const by=new Map<string,any[]>(); for(const e of all){if(!e.who||e.who==='Unknown')continue;by.set(e.who,[...(by.get(e.who)??[]),e]);}
let n=0,hit=0;for(const [who,l] of by){const words=l.reduce((a,e)=>a+e.words.length,0);if(words<15)continue;n++;const h=habits(l);if(h.length){hit++;console.log(who.slice(0,30),'verses',l.length,'words',words,h.map(x=>`${x.rule??x.letter} ${x.how||'∅'} ${x.off}/${x.asked}`).join(' ; '));}}
console.log('people with 15 words or more',n,'with a habit',hit);
if(set==='pro'){const s=new Map<string,any[]>();for(const e of all)s.set(e.id,[...(s.get(e.id)??[]),e]);let q=0;for(const [id,l] of s){const h=habits(l);if(h.length){q++;console.log('  session',id,h.map(x=>`${x.rule??x.letter} ${x.how||'∅'} ${x.off}/${x.asked}`).join(' ; '));}}console.log('sessions',s.size,'with a habit',q);}
// everybody mixed, in the order of the recordings: no one's habit
let m=0,k=0;for(let i=0;i+12<=all.length;i+=12){k++;const h=habits(all.slice(i,i+12));if(h.length){m++;if(m<9)console.log('  mixed',h.map(x=>`${x.rule??x.letter} ${x.how||'∅'} ${x.off}/${x.asked}`).join(' ; '));}}console.log('twelve verses of twelve people:',k,'with a habit',m);
