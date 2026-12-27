# the ten extra outputs from the last layer of the app's own int8 model
import sys,json,struct,numpy as np,onnx
S='/work/ml/'
def weights():
    f=open(S+'hf/model.safetensors','rb'); n=struct.unpack('<Q',f.read(8))[0]; h=json.loads(f.read(n)); base=8+n; W={}
    for k,v in h.items():
        if k.startswith('heads.'):
            a,b=v['data_offsets']; f.seek(base+a); W[k]=np.frombuffer(f.read(b-a),{'F32':np.float32,'F16':np.float16}[v['dtype']]).reshape(v['shape']).astype(np.float32)
    return W
def logits(H,W,lv):
    z=H@W[f'heads.{lv}.weight'].T+W[f'heads.{lv}.bias']; return z-np.log(np.exp(z-z.max(-1,keepdims=True)).sum(-1,keepdims=True))-z.max(-1,keepdims=True)
if __name__=='__main__':
    W=weights(); print({k:v.shape for k,v in W.items()})
    m=onnx.load('/rattil/public/model/tajweed-v2-int7.onnx'); names={o for n in m.graph.node for o in n.output}; t='/layer_norm/LayerNormalization_output_0'; print(t in names,[o.name for o in m.graph.output])
    m.graph.output.append(onnx.helper.make_tensor_value_info(t,onnx.TensorProto.FLOAT,None)); onnx.save(m,S+'int8-h.onnx')
    import onnxruntime as ort; s=ort.InferenceSession(S+'int8-h.onnx',providers=['CPUExecutionProvider']); x=np.random.randn(1,80,400).astype(np.float32); r=s.run(None,{'mel':x,'riwaya':np.zeros(1,np.int64)}); print([a.shape for a in r]); print('phonemes from the head equal the output:',np.abs(logits(r[1][0],W,'phonemes')-r[0][0]).max())
