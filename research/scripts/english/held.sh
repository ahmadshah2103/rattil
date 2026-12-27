# waits for the taught heads, then reads the recordings of the speakers that they have not heard: with and without the word list
cd /work/allah; while pgrep -f "teach.py 0 4 4 1" > /dev/null; do sleep 5; done
N='["allah","prophet","prophets","muhammad","quran","pharaoh","alms","gabriel","ishmael","worshippers"]'; export HELD=1 CFG="{\"plain\":[[],0],\"list\":[$N,2]}"
for h in now units all; do
  case $h in now) unset HEAD_FILE;; *) export HEAD_FILE=$PWD/head-$h-1-0of4.bin; [ -e "$HEAD_FILE" ] || continue;; esac
  for d in . more ctl; do for p in 0 1 2 3; do TAG=h$h node --no-warnings dec.ts $p 4 $d > out/hl-$h-$p.log 2>&1 & done; wait; done
done
python3 -I held.py; cat teach-units.txt teach-all.txt
