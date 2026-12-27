# Speed on the Mac

The app for the Mac runs in WebKit. No Mac was at hand, so all of this was measured with WebKitGTK at 1440 by 900 points, twice as sharp
as that (like a Retina screen), without a graphics card. The numbers are therefore larger than on a Mac. What counts is how they compare.

| From the click until the screen answers | Before | Now |
|---|---|---|
| Open a word | 697 ms | 138 ms |
| Open Display | 637 ms | 56 ms |
| Reading view, there and back | 856 ms | 214 ms |
| Open Verses for the first time | 572 ms | 196 ms |
| Longest work in one piece after a page is turned | about 110 ms | about 40 ms |
| Work for scrolling through 60 steps in Verses | 1600 ms | 660 ms |

## What was wrong

- **Moving the pages aside.** When WebKit moves a box that has the pages in it, it draws every page anew. Moving a layer inside each page
  costs next to nothing (`.shifts` in `styles.css`).
- **Fonts that come late.** Each font that arrives makes WebKit lay out and draw every text there is. The first card needed two more, at
  about 800 ms each. Now all are loaded before the first page (`ui/fonts.ts`).
- **The reading view.** All pages were drawn anew twice, when they began to grow and when they stopped. Now only the page in view is, once,
  and the growing is a movement. The others follow one by one.
- **Pages that are written ahead** came half a page at a time. Now it is a third of one, so a key or a finger can come in between.
- **The rosettes in the margin** came only when the page lay flat, about half a second after a key. Now those of the next pages are drawn
  already, and show themselves as soon as a page is lifted, about 0.13 seconds after the key. Turning costs no more than before.
- **Verses** took apart the text of all 6236 verses with each step, only to guess how long the list is.

## To remember

- `z-index`, a moved ancestor, a late font and `<text>` in an SVG are what makes WebKit draw or lay out much more than what has changed.
- Without a graphics card most of a frame is putting layers together. Only the work of the main thread says something about a Mac.
- Class names are shared by all of the app. Two of the new ones were taken already, and broke the size of the page and the heads of the surahs.
