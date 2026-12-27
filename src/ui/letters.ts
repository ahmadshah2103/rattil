// What this browser does with Arabic letters, tried out once when the app starts.
const SIZE = 40;

/** Some browsers draw every letter of a word at one height (WebKitGTK does), so that vowel signs land in the wrong place. */
function flattens(): boolean {
  const c = document.createElement('canvas'), W = (c.width = 80), H = (c.height = 160), g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return false;
  // The dot under a bāʾ stays where it is when the letter is given a vowel above.
  const foot = (t: string) => {
    g.clearRect(0, 0, W, H); g.font = `${SIZE}px "Scheherazade New"`; g.fillText(t, 20, 90);
    const d = g.getImageData(0, 0, W, H).data;
    let i = d.length - 1;
    while (i > 0 && d[i] < 90) i -= 4;
    return Math.floor(i / 4 / W);
  };
  return Math.abs(foot('ب') - foot('بَّ')) > 2;
}

/** Loads the letters, and takes the ones with the heights drawn in (see scripts/fonts.py) where they are needed. */
export async function prepareLetters() {
  const [f] = await document.fonts.load(`${SIZE}px "Scheherazade New"`, 'بَّ');
  if (f && flattens()) document.documentElement.classList.add('level');
}

/**
 * Whether letters stay joined when each has an element of its own, so that every coloured piece of a word can be one. Some browsers
 * join them, but measure each piece as if it stood alone, and the word is torn or has a hole (WebKit does, where a word is a box).
 */
let joins: boolean | undefined;
export function joined(): boolean {
  if (joins !== undefined) return joins;
  const row = document.createElement('div'), box = document.createElement('span');
  row.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;direction:rtl;font:80px var(--ar)';
  box.style.display = 'inline-block';
  row.append(box);
  document.body.append(row);
  const wide = (parts: string[]) => { box.replaceChildren(...parts.map((t) => { const e = document.createElement('span'); e.textContent = t; return e; })); return box.getBoundingClientRect().width; };
  joins = [['س', 'ج', 'ع', 'ه'], ['ٱ', 'ل', 'لَّ', 'هُ'], ['ٱ', 'لْ', 'حَ', 'ىُّ']].every((w) => Math.abs(wide([w.join('')]) - wide(w)) < 1.5);
  row.remove();
  return joins;
}
