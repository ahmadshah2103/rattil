// How long the nasal sounds of 5:109 were held by the 159 marked learners, against their own natural two counts.
import { readFileSync, readdirSync } from 'node:fs'; import { nativeModel } from '../native/nat.ts'; import { Session } from '/rattil/src/lib/engine/live.ts'; import { DEFAULT_WAY } from '/rattil/src/lib/tajweed/phonetize.ts'; import { idx, setQuran, wordsOf } from '/rattil/src/lib/quran.ts';
import { counts } from '/rattil/src/lib/engine/measure.ts'; import { writeFileSync } from 'node:fs';
setQuran(JSON.parse(readFileSync('/rattil/public/data/quran.json','utf8')));const real=await nativeModel('/rattil/public/model/tajweed-v2-int7.onnx');
const L=JSON.parse(readFileSync('../qdat/labels.json','utf8')),ws=wordsOf(idx(5,109)).slice(-8),out:any[]=[];
for(let n=0;n<159;n++){const b=readFileSync(`../qdat/wav/${String(n).padStart(3,'0')}.wav`);let o=12;while(b.toString('latin1',o,o+4)!=='data')o+=8+b.readUInt32LE(o+4);const q=new Int16Array(b.buffer.slice(b.byteOffset+o+8,b.byteOffset+b.length-((b.length-o-8)&1)));
 if(!n)console.log('rate',b.readUInt32LE(24),ws.map((w:any)=>w.text).join(' '));const S:any=new Session(ws,real as any,DEFAULT_WAY);S.push(Float32Array.from(q,v=>v/32768));const r=await S.finish();
 out.push({n,pace:r.pace,fit:r.fit,holds:r.words.flatMap((w:any)=>w.status==='ok'?w.holds.map((h:any)=>({w:w.w,rule:h.rule,secs:h.t1-h.t0,counts:h.counts,verdict:h.verdict})):[])});}
writeFileSync('short.json',JSON.stringify(out));
