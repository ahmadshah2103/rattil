# The letters of the 1441H print, from the digital mushaf of the King Fahd Complex to public/data/plates.
#
# Its pages are drawings: some 1,300 closed shapes each, in the order in which they were drawn, without a word of text. Which shape belongs
# to which word is found out here. The words of each line and roughly their places are known from our own pages, which a font writes. The
# shapes are given to them by their place, then by how many shapes, and of which kinds, the letters of a word have.
#
# 1. Get "1441 Hafs" from https://qurancomplex.gov.sa/mushaf-printing and unpack its 604 pages into <folder>/ai.
# 2. pip install pikepdf numpy scipy numba, and keep the app running: npm run dev
# 3. PLATES=<folder> sh scripts/plates/all.sh
#
# It takes some minutes, 2 GB on the disk, and four processors. Afterwards `npm run pages` shows what has changed.
import os
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..'))+'/'
HOME=os.path.abspath(os.environ['PLATES'])+'/'; PAGES=HOME+'ai/'; WORK=HOME+'work/'; os.makedirs(WORK,exist_ok=True)
QURAN=ROOT+'public/data/quran.json'; OUT=os.environ.get('PLATES_OUT',ROOT+'public/data/plates')+'/'
