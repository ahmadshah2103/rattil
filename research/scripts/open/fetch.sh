#!/bin/bash
S=/work; cd $S/open; P=$S/venv/bin/python
(for m in 9.0 13.0 30.0; do $P -I get3.py open $m >> more/open.log 2>&1; done) &
printf '%s\n' 0.0 0.1 0.3 1.0 11.0 12.0 19.0 2.0 2.1 22.0 24.0 25.0 26.0 26.1 27.0 28.0 29.0 3.0 4.0 5.0 6.0 7.0 8.0 | xargs -P 3 -I{} $P -I get3.py learn {} 40 >> more/learn.log 2>&1
wait; touch more/done
