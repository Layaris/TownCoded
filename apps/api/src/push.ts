/**
 * Web Push without payload: we only "ping" the browser; its service worker
 * then fetches the inbox itself. So nothing personal travels through push
 * services and no payload encryption is needed, only a VAPID signature.
 */
import type { Env } from './env.js';

/** Push services we are willing to contact (prevents SSRF through fake endpoints). */
export const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /\.notify\.windows\.com$/];

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

const b64url = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

/** A VAPID key pair: public key (uncompressed point, base64url) and private scalar `d` (base64url). */
export interface VapidKeys {
  pub: string;
  priv: string;
}

/** Keys set as Worker secrets win; without them the World object makes a pair once and keeps it (see World.vapid). */
export function envVapid(env: Env): VapidKeys | null {
  return env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY ? { pub: env.VAPID_PUBLIC_KEY, priv: env.VAPID_PRIVATE_KEY } : null;
}

/** A fresh P-256 key pair, so push works with no setup at all. */
export async function makeVapidKeys(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const raw = (await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
  return { pub: b64url(raw), priv: jwk.d! };
}

let keyCache: { pub: string; key: CryptoKey } | null = null;

async function signingKey(keys: VapidKeys): Promise<CryptoKey> {
  if (keyCache && keyCache.pub === keys.pub) return keyCache.key;
  const raw = fromB64url(keys.pub);
  const jwk: JsonWebKey = { kty: 'EC', crv: 'P-256', x: b64url(raw.slice(1, 33)), y: b64url(raw.slice(33, 65)), d: keys.priv, ext: false };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  keyCache = { pub: keys.pub, key };
  return key;
}

async function vapidJwt(audience: string, keys: VapidKeys, env: Env): Promise<string> {
  const enc = new TextEncoder();
  const header = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = b64url(
    enc.encode(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.PUBLIC_URL ?? 'mailto:admin@towncoded.invalid' })),
  );
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await signingKey(keys), enc.encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(sig)}`;
}

/** Returns the HTTP status from the push service (404/410 = subscription gone). */
export async function sendPing(endpoint: string, keys: VapidKeys, env: Env): Promise<number> {
  if (!isPushEndpoint(endpoint)) return 0;
  const jwt = await vapidJwt(new URL(endpoint).origin, keys, env);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { TTL: '86400', Urgency: 'high', Authorization: `vapid t=${jwt}, k=${keys.pub}`, 'Content-Length': '0' },
    // One after the other: a service that never answers would keep all the others waiting, and with them the clock of the games.
    signal: AbortSignal.timeout(8000),
  });
  await res.body?.cancel();
  return res.status;
}
