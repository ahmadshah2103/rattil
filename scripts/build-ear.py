# Makes the English listener of the page out of a published model: python3 -I scripts/build-ear.py <unpacked model> <public/model>
# The model: https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2
# Its large part stays an ONNX file. The two small ones become tables of whole numbers, which `src/lib/ear/reader.ts` works with by itself.
import json, struct, sys
from pathlib import Path
import numpy as np, onnx
from onnx import numpy_helper
from sentencepiece import sentencepiece_model_pb2 as pieces

src, out = map(Path, sys.argv[1:3])
name = lambda part, end='.onnx': src / f'{part}-epoch-12-avg-2-chunk-16-left-64{end}'
weights = lambda part: {i.name: numpy_helper.to_array(i) for i in onnx.load(name(part)).graph.initializer}
dec, joi = weights('decoder'), weights('joiner')
encoder = name('encoder', '.int8.onnx')
graph = onnx.load(encoder).graph
model = pieces.ModelProto()
model.ParseFromString((src / 'bpe.model').read_bytes())
order = {l.rsplit(' ', 1)[0]: int(l.rsplit(' ', 1)[1]) for l in (src / 'tokens.txt').read_text('utf8').strip().split('\n')}
assert [order[p.piece] for p in model.pieces] == list(range(500))

def shape(i): return [d.dim_value or 1 for d in i.type.tensor_type.shape.dim]
tables = {'words': dec['decoder.embedding.weight'], 'pair': dec['decoder.conv.weight'].reshape(320, 8), 'turn': dec['decoder_proj.weight'], 'units': joi['output_linear.weight']}
head = {
    'pieces': [p.piece if p.type == 1 else '' for p in model.pieces], 'scores': [round(p.score, 4) for p in model.pieces],
    # What the large part remembers from one piece of sound to the next.
    'state': [{'in': i.name, 'out': o.name, 'dims': shape(i), 'whole': i.type.tensor_type.elem_type == 7} for i, o in zip(graph.input[1:], graph.output[1:])],
    'tables': [{'name': n, 'rows': t.shape[0], 'cols': t.shape[1]} for n, t in tables.items()],
    'turnBy': [round(float(x), 6) for x in dec['decoder_proj.bias']], 'unitsBy': [round(float(x), 6) for x in joi['output_linear.bias']],
}
text = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode()
text += b' ' * (-len(text) % 4)
with open(out / 'english.bin', 'wb') as f:
    f.write(struct.pack('<I', len(text)) + text)
    # Each row has its own scale, in front of all rows.
    scales = {n: np.maximum(np.abs(t).max(1), 1e-9) / 127 for n, t in tables.items()}
    for n in tables: f.write(scales[n].astype('<f4').tobytes())
    for n, t in tables.items(): f.write(np.round(t / scales[n][:, None]).astype(np.int8).tobytes())
(out / 'english.onnx').write_bytes(encoder.read_bytes())
print((out / 'english.bin').stat().st_size, (out / 'english.onnx').stat().st_size, len(head['state']), head['state'][0], head['state'][-2:])
