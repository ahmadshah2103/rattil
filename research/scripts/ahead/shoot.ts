// Plays recordings to the recite page's listening. For every hold: the most that was shown while it lasted, what it was in the end, and when it first appeared.
// shoot.ts <list: name file surah verse> <part> <parts> <out>
import { openSync, readSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs'; import { nativeModel } from '/work/native/nat.ts';
import { Rounds } from '/rattil/src/lib/engine/rounds.ts'; import { DEFAULT_WAY } from '/rattil/src/lib/tajweed/phonetize.ts'; import { words } from '/rattil/src/lib/tajweed/text.ts'; import { refuge } from '/rattil/src/lib/heart.ts'; import { idx, setQuran, wordsOf } from '/rattil/src/lib/quran.ts'; import { orderFrom } from '/rattil/src/lib/spot.ts';
setQuran(JSON.parse(readFileSync('/rattil/public/data/quran.json','utf8')));const real=await nativeModel('/rattil/public/model/tajweed-v2-int7.onnx');
const [,,list,part,parts,out]=process.argv,L=(JSON.parse(readFileSync(list,'utf8')) as any[]).filter((_,i)=>i%+parts===+part);writeFileSync(out,'');
for(const {name,f,s,a,o:at,n} of L){const fd=openSync(f,'r'),b=Buffer.alloc(n*2);readSync(fd,b,0,n*2,at*2);const y=Float32Array.from(new Int16Array(b.buffer,b.byteOffset,n),v=>v/32768);
 const x=new Float32Array(16000+y.length+16000*4.5);let q=9;for(let i=0;i<x.length;i++){q=(q*16807)%2147483647;x[i]=(q/2147483647*2-1)*.0014;}for(let i=0;i<y.length;i++)x[16000+i]+=y[i];
 const o=orderFrom([idx(+s,+a),0],()=>undefined),vs=o.verses.map(({text,before:b,opens,was}:any)=>{const own=words(text),bas=b?words(b):[];return {ws:[...bas,...own],before:bas.length,opens,was};});
 const R:any=new Rounds(vs,o.k,real as any,DEFAULT_WAY,undefined,[words(refuge()),wordsOf(0)]),over:any[]=[],M=new Map<string,any>(),k0=o.k;
 for(let i=0;i<x.length;i+=960){R.push(x.subarray(i,i+960));if(!R.due())continue;const z=await R.listen(),t=(i+960)/16000;over.push(...z.over);if(z.k!==k0)continue;
  for(const h of z.live.holds){const k=`${h.w}/${h.c}/${h.rule}`,m=M.get(k)??M.set(k,{first:t,max:0,openMax:0,seen:[]}).get(k);m.max=Math.max(m.max,h.counts);if(h.open)m.openMax=Math.max(m.openMax,h.counts);m.seen.push([+t.toFixed(2),+h.counts.toFixed(1),h.open?1:0]);}}
 over.push(...await R.finish());const v=over.find((o:any)=>o.k===k0);
 appendFileSync(out,JSON.stringify({name,s:+s,a:+a,fit:v?.result.fit??0,pace:v?.result.pace,holds:v?v.result.words.flatMap((w:any)=>w.holds.map((h:any)=>({w:w.w,c:h.c,rule:h.rule,target:h.target,counts:+h.counts.toFixed(2),t0:h.t0,t1:h.t1,verdict:h.verdict,st:w.status,live:M.get(`${w.w}/${h.c}/${h.rule}`)??null}))):[],letters:v?v.result.words.flatMap((w:any)=>w.letters.map((l:any)=>[w.w,l.said??l.heard??l.s,l.c])):[]})+'\n');}
process.exit(0);
