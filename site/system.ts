/** Which system the visitor has. An iPad says that it is a Mac, but a Mac has no screen to touch. */
export const system = (() => { const u = navigator.userAgent; return /Android/.test(u) ? 'android' : /iPhone|iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'ios' : /Macintosh/.test(u) ? 'mac' : /Windows/.test(u) ? 'windows' : /Linux|X11/.test(u) ? 'linux' : ''; })();
// The button to the settings of a Mac is only there on one.
if (system === 'mac') document.documentElement.classList.add('on-mac');
