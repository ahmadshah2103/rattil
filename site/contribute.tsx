// The page for those who want to help. The commands on it can be copied.
import './look.ts';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Check, Copy } from 'lucide-react';

function CopyIt({ from }: { from: Element }) {
  const [done, set] = useState(false);
  useEffect(() => { if (!done) return; const id = setTimeout(() => set(false), 2200); return () => clearTimeout(id); }, [done]);
  return <button className="btn" onClick={() => void navigator.clipboard.writeText(from.textContent!.trim()).then(() => set(true), () => getSelection()?.selectAllChildren(from))}>{done ? <Check /> : <Copy />}<span role="status">{done ? 'Copied' : 'Copy'}</span></button>;
}
createRoot(document.getElementById('copy')!).render(<CopyIt from={document.querySelector('pre code')!} />);
