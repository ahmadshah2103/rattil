// What the listening model makes of recordings inside: node extract.ts <list> <part> <parts> <outdir>   list: name, file, gain, room
import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module';
import { MelStream, melInput, MELS, PAD } from '/rattil/src/lib/engine/mel.ts'; import { V } from '/rattil/src/lib/engine/align.ts'; import { INNER, keepInner } from '/rattil/src/lib/engine/decide.ts';
const ort=createRequire('/work/native/')('onnxruntime-node'),s=await ort.InferenceSession.create('/rattil/public/model/tajweed-v2-int7.onnx',{intraOpNumThreads:1,interOpNumThreads:1,executionMode:'sequential'});
const [,,list,part,parts,out]=process.argv;let k=0;
const load=(f:string)=>{const b=readFileSync(f);return f.endsWith('.pcm')?Float32Array.from(new Int16Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~1))),v=>v/32768):new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~3)));};
for(const l of readFileSync(list,'utf8').trim().split('\n')){const [name,file,gain,room]=l.split('\t');if(k++%+parts!==+part)continue;const o=`${out}/${name.replace(/[^\w-]/g,'_')}`;if(existsSync(o+'.i8'))continue;
 const y=load(file).subarray(0,16000*25),x=new Float32Array(y.length+6400),g=10**(+gain/20),r=10**(+room/20)*1.7;let q=9+k;for(let i=0;i<x.length;i++){q=(q*16807)%2147483647;x[i]=(q/2147483647*2-1)*r;}for(let i=0;i<y.length;i++)x[3200+i]=Math.max(-1,Math.min(1,x[3200+i]+y[i]*g));
 // As while somebody recites: windows of 2.4 seconds, of which the first 0.8 are left out
 const mel=new MelStream();mel.push(x);const F=mel.frames&~1,inn:Int8Array[]=[],lps:Float32Array[]=[];
 for(let a=0;a<F;a+=160){const from=a?a:0,w0=Math.max(0,a-80),w1=Math.min(F,a+160);const {data,frames}=melInput(mel,w0,w1,PAD,PAD),z=await s.run({mel:new ort.Tensor('float32',data,[1,MELS,frames]),riwaya:new ort.Tensor('int64',BigInt64Array.of(0n),[1])}),lp=z.logprobs.data as Float32Array,I=z.inner.data as Float32Array;const r0=(PAD+from-w0)/2,r1=(PAD+w1-w0)/2,b=new Int8Array((r1-r0)*INNER);keepInner(I.subarray(r0*INNER,r1*INNER),b,0);inn.push(b);lps.push(Float32Array.from(lp.subarray(r0*V,r1*V)));}
 const n=inn.reduce((c,v)=>c+v.length,0)/INNER,A=new Int8Array(n*INNER),P=new Float32Array(n*2);let u=0;inn.forEach((b,j)=>{A.set(b,u*INNER);const m=b.length/INNER;for(let t=0;t<m;t++){let top=0;for(let v=1;v<V;v++)if(lps[j][t*V+v]>lps[j][t*V+top])top=v;P[(u+t)*2]=top;P[(u+t)*2+1]=lps[j][t*V+top];}u+=m;});
 writeFileSync(o+'.lp',Buffer.from(P.buffer));writeFileSync(o+'.i8',Buffer.from(A.buffer));}
