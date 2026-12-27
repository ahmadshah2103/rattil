#!/bin/bash
# run.sh <list> <name>: four at a time
cd /work/din; mkdir -p out
for p in 0 1 2 3; do nice -n 5 node --no-warnings rig.ts $1 $p 4 out/$2-$p.jsonl > out/$2-$p.log 2>&1 & done; wait
