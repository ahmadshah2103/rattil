// The questions: the one in the address is open, and otherwise the one about the visitor's own system.
import './look.ts';
import { system } from './system.ts';

const show = (id: string) => { const x = document.getElementById(id); if (x instanceof HTMLDetailsElement) { x.open = true; return x; } return null; };
const asked = () => show(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
if (location.hash) asked(); else show(system);
addEventListener('hashchange', asked);
