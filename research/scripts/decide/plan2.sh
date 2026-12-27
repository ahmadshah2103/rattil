S=/work; cd $S/dec; r(){ "$@" $S/venv/bin/python -I train.py $s 0 1 60 4 > t/$s-0.txt 2>&1; tail -1 t/$s-0.txt; }
s=b; r env BATCH=6000; for s in c e d; do r env BATCH=3000 DROP=.08 LR=.8; done; s=a; r env BATCH=6000
