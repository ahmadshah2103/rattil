// Version numbers, and the notes that come with a release.
/** Whether `a` is a later version than `b`. */
export function later(a: string, b: string): boolean {
  const [x, y] = [a, b].map((v) => v.replace(/^v/, '').split(/[.-]/).map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
/** The points of a list, as they stand in the notes to a release. */
export const points = (text: string) => text.split('\n').flatMap((l) => /^\s*[-*] (.+?)( by @\S+ in \S+)?$/.exec(l)?.[1] ?? []);
