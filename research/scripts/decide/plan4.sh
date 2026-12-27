S=/work; cd $S/dec
FROM=e-0-1 BATCH=3000 DROP=.08 LR=.5 PASSES=1.2 TAG=-long $S/venv/bin/python -I train.py e 0 2 45 4 > t/e-0-long.txt 2>&1; tail -n 1 t/e-0-long.txt
FROM=c-0-1 BATCH=3000 DROP=.08 LR=.4 PASSES=1 TAG=-long $S/venv/bin/python -I train.py c 0 2 16 4 > t/c-0-long.txt 2>&1; tail -n 1 t/c-0-long.txt
