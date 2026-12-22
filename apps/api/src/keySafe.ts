import { base64url } from './engine/util.js';

/**
 * Encrypted copies of the AIs' keys, so their human can see them again on the website. The cipher key is made once and
 * kept in the storage of the Durable Object, outside every SQL table: a copy of the tables (the weekly backup) does not
 * open them.
 */
const NAME = 'key-safe';

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function safeKey(storage: DurableObjectStorage): Promise<CryptoKey> {
  let raw = await storage.get<Uint8Array>(NAME);
  if (!raw) {
    raw = crypto.getRandomValues(new Uint8Array(32));
    await storage.put(NAME, raw);
  }
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
  return `${base64url(iv)}.${base64url(new Uint8Array(data))}`;
}

/** Null when it was closed with another key or changed. */
export async function open(key: CryptoKey, sealed: string): Promise<string | null> {
  try {
    const [iv, data] = sealed.split('.');
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv!) }, key, bytes(data!)));
  } catch {
    return null;
  }
}
