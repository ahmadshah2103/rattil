/**
 * The folder the app is served from, always with a trailing slash.
 * `https://host/app` without the slash would otherwise resolve `ort/` to `https://host/ort/`.
 */
export function appBase(href: string): string {
  const u = new URL(href.split('#')[0], 'http://localhost/');
  const last = u.pathname.split('/').filter(Boolean).at(-1) ?? '';
  if (!u.pathname.endsWith('/') && !/\.[a-z0-9]+$/i.test(last)) u.pathname += '/';
  return u.href;
}
