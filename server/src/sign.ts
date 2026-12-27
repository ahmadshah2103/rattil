// Signed links: whoever has one may load that one file for a while, straight from the storage, without a key and without the server in between.
// This is version 4 of Amazon's signature, which Cloudflare's storage understands too.
const bytes = new TextEncoder();
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async (t: string) => hex(await crypto.subtle.digest('SHA-256', bytes.encode(t)));
async function mac(key: BufferSource, t: string): Promise<ArrayBuffer> {
  return crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), bytes.encode(t));
}
/** Everything but letters, digits and -_.~ is written as %XX, also what encodeURIComponent leaves alone. */
const safe = (t: string) => encodeURIComponent(t).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** `id` and `secret`: a key to the storage that can only read. */
export interface Key { id: string; secret: string; region?: string }
/** A link to `address` that works for `seconds`. */
export async function signed(address: string, key: Key, seconds: number, now = new Date()): Promise<string> {
  const u = new URL(address), at = now.toISOString().replace(/[-:]|\.\d+/g, ''), scope = `${at.slice(0, 8)}/${key.region ?? 'auto'}/s3/aws4_request`;
  const query = Object.entries({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${key.id}/${scope}`, 'X-Amz-Date': at, 'X-Amz-Expires': String(seconds), 'X-Amz-SignedHeaders': 'host',
  }).map(([k, v]) => `${safe(k)}=${safe(v)}`).sort().join('&');
  const ask = ['GET', u.pathname, query, `host:${u.host}`, '', 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  let k: ArrayBuffer = await mac(bytes.encode(`AWS4${key.secret}`), at.slice(0, 8));
  for (const part of [key.region ?? 'auto', 's3', 'aws4_request']) k = await mac(k, part);
  const signature = hex(await mac(k, ['AWS4-HMAC-SHA256', at, scope, await sha256(ask)].join('\n')));
  return `${u.origin}${u.pathname}?${query}&X-Amz-Signature=${signature}`;
}
