// Puts prepared files into the storage and makes them the newest. What has not changed is left alone, by the server itself.
// Usage: RATTIL_PUBLISH=… node server/jobs/publish.ts <folder> [names]        words.pack becomes “words”; words.about.json, if there is one,
// goes with it. The names are of files to take back: nobody gets them any more, and whoever has one deletes it.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SERVER } from '../../src/lib/server.ts';

const [folder, ...back] = process.argv.slice(2), { RATTIL_PUBLISH } = process.env, home = process.env.RATTIL_SERVER || SERVER;
const files = folder && existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.pack')).sort() : [];
if (!files.length) { console.log('There is nothing new.'); process.exit(0); }
if (!folder || !RATTIL_PUBLISH) { console.error('Usage: RATTIL_PUBLISH=… node server/jobs/publish.ts <folder>'); process.exit(1); }

/** A line that breaks is no reason to give up. What the server refuses is. */
async function send(path: string, method: string, body: BodyInit): Promise<unknown> {
  for (let go = 0; ; go++) {
    const r = await fetch(`${home}${path}`, { method, body, headers: { Authorization: `Bearer ${RATTIL_PUBLISH}` }, signal: AbortSignal.timeout(300_000) }).catch((e: Error) => e);
    if (r instanceof Response && r.ok) return r.json();
    if (go === 3 || (r instanceof Response && r.status < 500)) throw new Error(`${method} ${path}: ${r instanceof Response ? `${r.status} ${await r.text()}` : r.message}`);
    await new Promise((ok) => setTimeout(ok, 3000 * 3 ** go));
  }
}
const list: Record<string, unknown> = Object.fromEntries(back.map((id) => [id, null]));
for (const f of files) {
  const id = f.slice(0, -5), data = readFileSync(join(folder, f)), hash = createHash('sha256').update(data).digest('hex'), about = join(folder, `${id}.about.json`);
  const { there } = await send(`/v1/files/${hash}`, 'PUT', data) as { there: boolean };
  list[id] = { hash, size: data.length, ...(existsSync(about) ? { about: JSON.parse(readFileSync(about, 'utf8')) } : {}) };
  console.log(`${id}: ${(data.length / 1e6).toFixed(2)} MB, ${there ? 'was there already' : 'is new'}`);
}
console.log(await send('/v1/list', 'POST', JSON.stringify({ files: list })));
