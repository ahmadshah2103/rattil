// What the listening model makes of recordings inside: node extract.ts <list> <part> <parts> <outdir>   list: name, file, gain, room
import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module';
import { MelStream, melInput, MELS, PAD } from '/rattil/src/lib/engine/mel.ts'; import { V } from '/rattil/src/lib/engine/align.ts'; import { INNER, keepInner } from '/rattil/src/lib/engine/decide.ts';
const ort=createRequire('/work/native/')('onnxruntime-node'),s=await ort.InferenceSession.create('/rattil/public/model/tajweed-v2-int7.onnx',{intraOpNumThreads:1,interOpNumThreads:1,executionMode:'sequential'});
const [,,list,part,parts,out]=process.argv;let k=0;
const load=(f:string)=>{const b=readFileSync(f);return f.endsWith('.pcm')?Float32Array.from(new Int16Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~1))),v=>v/32768):new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+(b.length&~3)));};
async function run(x:Float32Array){const mel=new MelStream();mel.push(x);const F=mel.frames&~1,inn:Int8Array[]=[],lps:Float32Array[]=[];
 for(let a=0;a<F;a+=160){const w0=Math.max(0,a-80),w1=Math.min(F,a+160),{data,frames}=melInput(mel,w0,w1,PAD,PAD),z=await s.run({mel:new ort.Tensor('float32',data,[1,MELS,frames]),riwaya:new ort.Tensor('int64',BigInt64Array.of(0n),[1])}),lp=z.logprobs.data as Float32Array,I=z.inner.data as Float32Array,r0=(PAD+a-w0)/2,r1=(PAD+w1-w0)/2,b=new Int8Array((r1-r0)*INNER);keepInner(I.subarray(r0*INNER,r1*INNER),b,0);inn.push(b);lps.push(Float32Array.from(lp.subarray(r0*V,r1*V)));}
 const n=inn.reduce((c,v)=>c+v.length,0)/INNER,A=new Int8Array(n*INNER),P=new Float32Array(n*2);let u=0;inn.forEach((b,j)=>{A.set(b,u*INNER);const m=b.length/INNER;for(let t=0;t<m;t++){let top=0;for(let v=1;v<V;v++)if(lps[j][t*V+v]>lps[j][t*V+top])top=v;P[(u+t)*2]=top;P[(u+t)*2+1]=lps[j][t*V+top];}u+=m;});return {A,P};}
// The voice alone is heard first: it tells which of the sounds in the mixture are its own
for(const l of readFileSync(list,'utf8').trim().split('\n')){const [name,vf,vg,of,og,va,oa]=l.split('\t');if(k++%+parts!==+part)continue;const o=`${out}/${name.replace(/[^\w-]/g,'_')}`;if(existsSync(o+'.i8'))continue;
 const v=load(vf).subarray(0,16000*9),w=load(of).subarray(0,16000*8),a=Math.round(+va*16000),b=oa==='end'?a+v.length+Math.round(4000*(k%4)):Math.round(+oa*16000),n=Math.max(a+v.length,Math.min(b+w.length,a+v.length+16000*3))+6400,x=new Float32Array(n),y=new Float32Array(n);let q=9+k;
 for(let i=0;i<n;i++){q=(q*16807)%2147483647;x[i]=y[i]=(q/2147483647*2-1)*.0014;}
 for(let i=0;i<v.length;i++){x[a+i]+=v[i]*10**(+vg/20);y[a+i]=x[a+i];}
 if(oa==='0')for(let i=0;i<n;i++)x[i]+=w[i%w.length]*10**(+og/20);else for(let i=0;i<w.length&&b+i<n;i++)x[b+i]+=w[i]*10**(+og/20);
 for(let i=0;i<n;i++)x[i]=Math.max(-1,Math.min(1,x[i]));
 const m=await run(x),c=await run(y),L=new Int8Array(m.P.length/2);
 for(let t=0;t<L.length;t++){let own=0,near=0;for(let d=-8;d<=8;d++){const u=t+d;if(u<0||u>=L.length)continue;if(c.P[2*u]&&c.P[2*u+1]>Math.log(.5)){near=1;if(Math.abs(d)<=2&&c.P[2*u]===m.P[2*t])own=1;}}L[t]=own?1:near?0:-1;}
 writeFileSync(o+'.lp',Buffer.from(m.P.buffer));writeFileSync(o+'.lab',Buffer.from(L.buffer));writeFileSync(o+'.i8',Buffer.from(m.A.buffer));}
