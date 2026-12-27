// the listening model with the native runtime, for experiments only (much faster than WebAssembly)
import { createRequire } from 'node:module'; import { MELS, melInput, PAD } from '/rattil/src/lib/engine/mel.ts'; import { V } from '/rattil/src/lib/engine/align.ts';
const ort=createRequire('/work/native/')('onnxruntime-node');
export async function nativeModel(path='/rattil/public/model/tajweed-v2-int7.onnx',threads=1){const s=await ort.InferenceSession.create(path,{intraOpNumThreads:threads,interOpNumThreads:1,executionMode:'sequential'});
 return async(mel:any,a:number,b:number,l=PAD,r=PAD)=>{const {data,frames}=melInput(mel,a,b,l,r);const out=await s.run({mel:new ort.Tensor('float32',data,[1,MELS,frames]),riwaya:new ort.Tensor('int64',BigInt64Array.of(0n),[1])});const lp=Float32Array.from(out.logprobs.data as Float32Array);return {lp,T:lp.length/V};};}
