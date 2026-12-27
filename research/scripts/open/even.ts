// How even are professional reciters? The limits in src/lib/review/even.ts are held against openly licensed recordings: each surah of each reciter is one recitation.
// node even.ts <part> <parts> <out>
import { openSync, readFileSync, readSync, writeFileSync } from 'node:fs'; import { nativeModel } from '/work/native/nat.ts';
import { Session } from '/rattil/src/lib/engine/live.ts'; import { idx, setQuran, wordsOf } from '/rattil/src/lib/quran.ts'; import { holdsIn, LIMITS, paceIn, type Take } from '/rattil/src/lib/review/even.ts'; import { heardIn } from '/rattil/src/lib/review/lengths.ts'; import { DEFAULT_WAY } from '/rattil/src/lib/tajweed/phonetize.ts';
const S='/work/',[,,part,parts,out]=process.argv;setQuran(JSON.parse(readFileSync('/rattil/public/data/quran.json','utf8')));const hear=await nativeModel('/rattil/public/model/tajweed-v2-int7.onnx');
const by=new Map<string,any[]>();for(const v of JSON.parse(readFileSync(S+'open/test/verses.json','utf8')))if(wordsOf(idx(v[1],v[2])).length===v[3])by.set(`${v[0]} ${v[1]}`,[...(by.get(`${v[0]} ${v[1]}`)??[]),v]);
const fd:any={},lines:string[]=[];let k=0;
for(const [key,vs] of by){if(vs.length<5||k++%+parts!==+part)continue;const takes:Take[]=[];
 for(const [m,s,a,n,ps] of vs.slice(0,20)){fd[m]??=openSync(`${S}open/test/${m}.pcm`,'r');const seg=ps.map((p:any)=>{const b=Buffer.alloc(p[2]*2);readSync(fd[m],b,0,p[2]*2,p[1]*2);return new Int16Array(b.buffer,b.byteOffset,p[2]);}),gap=8000,x=new Float32Array(seg.reduce((q:number,y:any)=>q+y.length+gap,gap));let at=gap;for(const y of seg){for(let i=0;i<y.length;i++)x[at+i]=y[i]/32768;at+=y.length+gap;}
  const v=idx(s,a),q=new Session(wordsOf(v),hear as any,m==='30.0'?{munfasil:2,muttasil:4,arid:2}:DEFAULT_WAY);q.push(x);const h=heardIn(`${a}`,{v,from:0,to:n-1,t0:0,t1:x.length/16000} as any,0,await q.finish());if(h)takes.push(h.take);}
 const all=holdsIn(takes,{...LIMITS,short:Infinity,long:Infinity} as any).map(z=>({t:z.target,rule:z.rule,far:z.list.map(h=>+Math.abs(h.counts-z.usual).toFixed(2))})),p=paceIn(takes,LIMITS);
 lines.push(JSON.stringify({key,n:takes.length,all,noted:holdsIn(takes).filter(z=>z.uneven).map(z=>[z.rule,z.list.filter(h=>h.off).length,z.list.length]),drift:p&&+p.drift.toFixed(2),drifts:p?.drifts,slower:p?.list.map(x=>+x.slower.toFixed(2)),jumps:p?.list.filter(x=>x.jump).length}));writeFileSync(out,lines.join('\n')+'\n');}
console.log(part,lines.length);
