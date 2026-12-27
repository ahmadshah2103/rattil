# What one training step of our model takes: step.py <seconds a clip> <clips a step> <steps> <autocast 0|1>
import sys,time,resource,json,torch,torch.nn as nn,torch.nn.functional as F
S='/work/'; sys.path.insert(0,S+'ml/hf')
from transformers import WhisperConfig; from transformers.models.whisper.modeling_whisper import WhisperEncoder
import modeling; from safetensors.torch import load_file
sec,B,N,ac=float(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]); torch.set_num_threads(int(sys.argv[5]) if len(sys.argv)>5 else 4)
cfg=WhisperConfig(d_model=512,encoder_layers=6,encoder_attention_heads=8,encoder_ffn_dim=2048,num_mel_bins=80,max_source_positions=1500)
m=modeling.HifzStudent(WhisperEncoder(cfg)); print(m.load_state_dict(load_file(S+'ml/hf/model.safetensors'),strict=False)); print('parameters',sum(p.numel() for p in m.parameters())/1e6)
def enc(self,mel,frames=None,riwaya=None):
    e=self.enc; x=F.gelu(e.conv1(mel)); x=F.gelu(e.conv2(x)).transpose(1,2); x=x+e.embed_positions.weight[:x.shape[1]]
    for l in e.layers:
        o=l(x,attention_mask=None); x=o[0] if isinstance(o,tuple) else o
    return e.layer_norm(x)
modeling.HifzStudent.encode=enc
opt=torch.optim.AdamW([p for p in m.parameters() if p.requires_grad],lr=1e-5); T=int(sec*100)//2*2; L=int(sec*9); print('before',resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e6,'GB'); ts=[]
for i in range(N):
    t=time.time(); mel=torch.randn(B,80,T); y=torch.randint(1,43,(B,L)); 
    with torch.autocast('cpu',dtype=torch.bfloat16,enabled=bool(ac)): h=m(mel)['phonemes']
    loss=F.ctc_loss(h.float().log_softmax(-1).transpose(0,1),y,torch.full((B,),T//2),torch.full((B,),L),zero_infinity=True); loss.backward(); nn.utils.clip_grad_norm_(m.parameters(),1.); opt.step(); opt.zero_grad(); ts.append(time.time()-t)
s=sorted(ts)[len(ts)//2]; print(f'{B} clips of {sec} s: {s:.2f} s a step, {B*sec/s:.1f} s of sound a second, most memory {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e6:.2f} GB')
