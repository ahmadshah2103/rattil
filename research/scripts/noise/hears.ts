// What the model hears in a whole recording, and how surely it is a reciter: hears.ts <ids…>
import { readFileSync } from 'node:fs'; import { nativeModel } from '../native/nat.ts'; import { MelStream } from '/rattil/src/lib/engine/mel.ts'; import { SYMBOLS, V } from '/rattil/src/lib/engine/align.ts'; import { Reciter } from '/rattil/src/lib/engine/reciter.ts';
const real=await nativeModel('/rattil/public/model/tajweed-v2-int7.onnx'),rows=JSON.parse(readFileSync('/work/ml/reta/rows.json','utf8'));
for(const id of process.argv.slice(2)){const b=readFileSync(`/work/ml/reta/pcm/${id}.pcm`),i16=new Int16Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~1))),x=Float32Array.from(i16,v=>v/32768);
 const mel=new MelStream();mel.push(x);const end=mel.frames&~1,h=await real(mel,0,end),r=new Reciter();r.take(0,h.inner);let out='',was=0;const s:number[]=[];
 for(let t=0;t<h.T;t++){let k=0;for(let j=1;j<V;j++)if(h.lp[t*V+j]>h.lp[t*V+k])k=j;if(k&&k!==was){out+=SYMBOLS[k];s.push(r.sure(t));}was=k;}
 let e=0;for(const v of x)e+=v*v;console.log(id,(x.length/16000).toFixed(1)+' s',(10*Math.log10(e/x.length)).toFixed(0)+' dB',rows[+id].Aya,'| heard:',out,'| sure',s.map(v=>v.toFixed(0)).join(' '));}
