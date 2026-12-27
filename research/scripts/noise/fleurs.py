# The first recordings of an archive, read as it comes in
import sys,tarfile,subprocess,urllib.request
lang,n=sys.argv[1],int(sys.argv[2])
r=urllib.request.urlopen(f'https://huggingface.co/datasets/google/fleurs/resolve/main/data/{lang}/audio/dev.tar.gz',timeout=60); k=0; t=tarfile.open(fileobj=r,mode='r|gz')
for m in t:
    if not m.isfile() or not m.name.endswith('.wav'): continue
    b=t.extractfile(m).read(); p=subprocess.run(['ffmpeg','-v','error','-i','pipe:0','-ac','1','-ar','16000','-f','f32le','pipe:1'],input=b,capture_output=True)
    open(f'pcm/talk_{lang}_{k:02d}.f32','wb').write(p.stdout); k+=1
    if k>=n: break
print(lang,k)
