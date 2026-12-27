import { createRequire } from 'node:module'; import { MELS, melInput, PAD } from '/rattil/src/lib/engine/mel.ts';
const ort=createRequire('/work/native/')('onnxruntime-node'),S='/work/trial/',o={intraOpNumThreads:1,interOpNumThreads:1,executionMode:'sequential'};
export async function models(name:string){const s=await ort.InferenceSession.create(S+'ear.onnx',o),d=await ort.InferenceSession.create(S+name+'.onnx',o);
 return {real:async(mel:any,a:number,b:number)=>{const {data,frames}=melInput(mel,a,b,PAD,PAD),out=await s.run({mel:new ort.Tensor('float32',data,[1,MELS,frames]),riwaya:new ort.Tensor('int64',BigInt64Array.of(0n),[1])}),lp=Float32Array.from(out.logprobs.data as Float32Array);return {lp,T:lp.length/43,inner:Float32Array.from(out.inner.data as Float32Array)};},
  decide:async({x,g,n}:any)=>Float32Array.from((await d.run({x:new ort.Tensor('int8',x,[n,10,192]),g:new ort.Tensor('float32',g,[n,2])})).said.data as Float32Array)};}
