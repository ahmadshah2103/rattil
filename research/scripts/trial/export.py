# export.py <checkpoint> <name>: the decision model as ONNX, weights rounded to 7 bits, and the listening model with its inner layer as a second output
import sys,os; S='/work/'; sys.path.insert(0,S+'dec'); A=sys.argv; sys.argv=[A[0]]
from model import *; import onnx; from onnx import helper as h, numpy_helper as nh, TensorProto as tp
from onnxruntime.quantization import quantize_dynamic,QuantType
ck,name=A[1],A[2]; c=torch.load(ck); m=Decide(c['size']).eval(); m.load_state_dict(c['m'])
class Out(nn.Module):
    # one recitation at a time: x (N,10,192), g (N,2) -> log probabilities (N,44)
    def __init__(s,m): super().__init__(); s.m=m
    def forward(s,x,g):
        m=s.m; x=(x.float()/32)[None]; g=g[None]; N=x.shape[1]; y=m.j(torch.cat([F.gelu(m.i(x)).flatten(2),g],-1)); i=torch.arange(N); r=i[None]-i[:,None]; rel=r.clamp(-NEAR,NEAR)+NEAR; far=(r.abs()>NEAR).float()*-1e4
        for b in m.b:
            q,k,v=b.q(b.n1(y)).view(1,N,3,b.h,-1).permute(2,0,3,1,4).unbind(0); a=(q@k.transpose(-1,-2))*(1/math.sqrt(q.shape[-1]))+b.r[:,rel][None]+far; y=y+b.o((a.softmax(-1)@v).transpose(1,2).reshape(1,N,-1)); y=y+b.f(b.n2(y))
        return m.out(m.n(y)).log_softmax(-1)[0]
o=Out(m).eval(); N=17; x=(torch.randn(N,10,192)*32).round().clamp(-127,127).to(torch.int8); g=torch.randn(N,2); ref=torch.log_softmax(m(x.float()[None]/32,g[None],torch.tensor([N])).float(),-1)[0]; print('same as in training',(o(x,g)-ref).abs().max().item())
torch.onnx.export(o,(x,g),S+f'trial/{name}-f.onnx',input_names=['x','g'],output_names=['said'],dynamic_axes={'x':{0:'n'},'g':{0:'n'},'said':{0:'n'}},opset_version=17,dynamo=False)
quantize_dynamic(S+f'trial/{name}-f.onnx',S+f'trial/{name}.onnx',weight_type=QuantType.QInt8,reduce_range=True,per_channel=True,op_types_to_quantize=['MatMul','Gemm'])
print({f:os.path.getsize(S+f'trial/{f}') for f in(f'{name}-f.onnx',f'{name}.onnx')}); print(sorted({n.op_type for n in onnx.load(S+f'trial/{name}.onnx').graph.node}))
if not os.path.exists(S+'trial/ear.onnx'):
    P=np.load(D+'pca.npz'); e=onnx.load('/rattil/public/model/tajweed-v2-int7.onnx'); G=e.graph; G.initializer.extend([nh.from_array(P['mu'].astype(np.float32),'inner_mean'),nh.from_array((P['v']/P['sd']).astype(np.float32),'inner_axes')])
    G.node.extend([h.make_node('Sub',['/layer_norm/LayerNormalization_output_0','inner_mean'],['inner_off']),h.make_node('MatMul',['inner_off','inner_axes'],['inner'])]); G.output.append(h.make_tensor_value_info('inner',tp.FLOAT,[1,None,192])); onnx.checker.check_model(e); onnx.save(e,S+'trial/ear.onnx'); print('ear',os.path.getsize(S+'trial/ear.onnx'))
