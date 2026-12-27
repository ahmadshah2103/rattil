# 7-bit versions of the model for processors without VNNI
import onnx,sys,numpy as np
from onnxruntime.quantization import quantize_dynamic,QuantType
from onnxruntime.quantization.shape_inference import quant_pre_process
S='/work/'
def about(p):
    m=onnx.load(p); ini={i.name:i for i in m.graph.initializer}; k=[]
    for n in m.graph.node:
        if n.op_type in('MatMulInteger','ConvInteger'):
            w=[ini[x] for x in n.input[:2] if x in ini]
            if w: a=onnx.numpy_helper.to_array(w[0]); k.append((n.op_type,a.dtype.name,a.shape,int(a.min()),int(a.max()),len(n.input)))
    print(p.split('/')[-1],len(k),k[:2],k[-1],'zero points per channel:',{onnx.numpy_helper.to_array(ini[n.input[3]]).size for n in m.graph.node if n.op_type=='MatMulInteger' and len(n.input)>3 and n.input[3] in ini})
about(S+'models/hisn/model-int8.onnx')
src=S+'models/hisn/model-fp32.onnx'
quant_pre_process(src,'pre.onnx',skip_symbolic_shape=True)
for name,pc in (('seven-a',False),('seven-b',True)):
    quantize_dynamic('pre.onnx',f'{name}.onnx',weight_type=QuantType.QInt8,reduce_range=True,per_channel=pc); about(f'{name}.onnx')
