// The head of a page. It stays in view, with the way back in it.
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useCame } from '../lib/nav.ts';

/** `to`: where it leads for somebody who did not come from another page. */
export const Back = ({ to }: { to: string }) => <a className="btn icon quiet" href={to} data-back="" aria-label="Back"><ArrowLeft /></a>;
/** On a page that has a tab of its own on a wide screen: there it is only for those who came over a link. */
export function Exit({ to = '#/' }: { to?: string }) {
  const came = useCame();
  return <a className={`btn icon quiet${came ? '' : ' only-s'}`} href={to} data-back="" aria-label="Back"><ArrowLeft /></a>;
}
export const Bar = ({ back, title, children }: { back: ReactNode; title?: ReactNode; children?: ReactNode }) => (
  <header className="bar">{back}{title && <h1>{title}</h1>}{children}</header>
);
