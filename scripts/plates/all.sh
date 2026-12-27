#!/bin/sh
# Makes public/data/plates. See where.py.
set -e
cd "$(dirname "$0")"
python3 read.py 1 303 && python3 read.py 303 605
python3 shapes.py
python3 smooth.py .03
node --no-warnings lines.ts
node measure.cjs
python3 match.py
python3 cut.py 3 30 .35 .5 1
python3 rects.py
python3 level.py
python3 write.py
python3 around.py
