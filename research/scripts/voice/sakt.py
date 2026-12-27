# the pause of a sakt, from the loudness alone: the longest quiet stretch in the seconds around the place, and at all other word joints
import json,glob,subprocess,numpy as np
S='/work/voice/special/'
def env(f):
    x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','16000','-f','f32le','-'],capture_output=True).stdout,np.float32); n=len(x)//160; return 10*np.log10((x[:n*160].reshape(n,160)**2).mean(1)+1e-9)
for v in ('036052','075027','083014'):
    for d in ('Husary_64kbps','Minshawy_Murattal_128kbps','Alafasy_64kbps','Khaalid_Abdullaah_al-Qahtaanee_192kbps','Abdul_Basit_Murattal_192kbps'):
        e=env(S+d+'/'+v+'.mp3'); top=np.percentile(e,90); q=e<top-25; o=[];a=None
        for i,b in enumerate(list(q)+[False]):
            if b and a is None: a=i
            if not b and a is not None:
                if i-a>=9 and a>20 and i<len(e)-20: o.append((round(a/100,2),round((i-a)/100,2)))
                a=None
        print(v,d[:8],f'{len(e)/100:.1f} s, quiet inside:',o)
