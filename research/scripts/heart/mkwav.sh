#!/bin/bash
# mkwav.sh out.wav reciter verse…   ("-" is half a second of silence): a recitation to be played into the microphone
S=/work; out=$1; r=$2; shift 2; in=(); n=0; f=""
for v in "$@"; do if [ "$v" = "-" ]; then in+=(-f lavfi -t 0.5 -i anullsrc=r=48000:cl=mono); else p=$S/audio/$r/$v.mp3; [ -f $p ] || p=$(ls $S/audio/*/$v.mp3 | head -1); in+=(-i $p); fi; f="$f[$n:a]aresample=48000,aformat=channel_layouts=mono[a$n];"; n=$((n+1)); done
c=""; for ((i=0;i<n;i++)); do c="$c[a$i]"; done
ffmpeg -v error -y "${in[@]}" -filter_complex "$f${c}concat=n=$n:v=0:a=1[o]" -map "[o]" -ar 48000 -ac 1 -c:a pcm_s16le $out
