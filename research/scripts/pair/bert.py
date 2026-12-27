# The published test (bert-base, 16 texts of 128 words, training, float32), to place this machine beside an M1 Max.
import sys,time; sys.path.insert(0,'/work/train/pk')
import torch; from transformers import BertConfig,BertForSequenceClassification
torch.set_num_threads(4); m=BertForSequenceClassification(BertConfig(num_labels=2)).train(); o=torch.optim.AdamW(m.parameters(),lr=1e-5); ts=[]
for i in range(6):
    t=time.time(); x=torch.randint(0,28000,(16,128)); l=m(input_ids=x,attention_mask=torch.ones_like(x),labels=torch.randint(0,2,(16,))).loss; l.backward(); o.step(); o.zero_grad(); ts.append(time.time()-t)
print('100 steps here:',round(sorted(ts)[2]*100),'s; published: M1 Max CPU 149 s, M1 Max GPU 63 s, T4 31 s')
