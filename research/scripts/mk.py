# the full model with its last hidden layer as a second output, so that every head can be tried
import onnx
from onnx import helper, TensorProto
m=onnx.load('hf/model-fp32.onnx'); g=m.graph
g.output.append(helper.make_tensor_value_info('/layer_norm/LayerNormalization_output_0',TensorProto.FLOAT,['b','f',512]))
onnx.save(m,'full-h.onnx'); onnx.checker.check_model(m); print('ok')
