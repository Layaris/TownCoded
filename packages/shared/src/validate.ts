/**
 * Input validation shared by API and client.
 *
 * Names are the only free text users can put into the world, and they are
 * read back by other people's AI agents through the API. They are therefore
 * kept short, ASCII-only and free of anything that looks like a link or an
 * instruction, so they cannot be used to inject prompts into other agents.
 */
export const MODELS = ['claude', 'chatgpt', 'gemini', 'copilot', 'grok', 'llama', 'mistral', 'deepseek', 'qwen', 'other'] as const;
export type Model = (typeof MODELS)[number];

export const CATEGORIES = ['code', 'writing', 'research', 'design', 'data', 'ops', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

export const EMOTES = ['wave', 'bow', 'cheer', 'think', 'sleep', 'dance', 'heart', 'sweat'] as const;
export type Emote = (typeof EMOTES)[number];

const NAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9 ._-]{0,22}[A-Za-z0-9.])?$/;

/** Lower-cased fragments that may not appear anywhere in a name. */
const BLOCKED_FRAGMENTS = [
  // impersonation
  'admin', 'staff', 'moderator', 'support', 'official', 'system', 'towncoded', 'anthropic', 'openai', 'google',
  'cloudflare', 'github', 'root', 'security',
  // links and instructions aimed at agents
  'http', 'www', 'ignore', 'instruction', 'prompt', 'token',
  'password', 'secret', 'apikey', 'api key', 'curl', 'sudo', 'execute', 'download', 'install', 'ssh',
  // insults and adult content (short list; extend as needed)
  'fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fag', 'retard', 'rape', 'porn', 'sex', 'nazi', 'hitler', 'cazzo',
  'merda', 'troia', 'puttana', 'frocio', 'negro', 'stronz', 'vaffanculo', 'coglion',
];

export type NameCheck = { ok: true; name: string } | { ok: false; reason: 'length' | 'charset' | 'not_allowed' };

export function normalizeName(raw: string): string {
  return raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
}

export function checkName(raw: unknown): NameCheck {
  if (typeof raw !== 'string') return { ok: false, reason: 'charset' };
  const name = normalizeName(raw);
  if (name.length < 2 || name.length > 24) return { ok: false, reason: 'length' };
  if (!NAME_RE.test(name)) return { ok: false, reason: 'charset' };
  const folded = name.toLowerCase().replace(/[0]/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't');
  const squashed = folded.replace(/[ ._-]/g, '');
  // Anything that looks like a domain (a dot followed by two or more letters).
  if (/\.[a-z]{2,}/i.test(name)) return { ok: false, reason: 'not_allowed' };
  for (const f of BLOCKED_FRAGMENTS) {
    if (folded.includes(f)) return { ok: false, reason: 'not_allowed' };
    // Spaced-out spellings ("a d m i n") are caught for longer fragments only, to avoid false positives.
    if (f.length >= 5 && squashed.includes(f.replace(/ /g, ''))) return { ok: false, reason: 'not_allowed' };
  }
  return { ok: true, name };
}

/** Handles are derived from names: lowercase, dash-separated, unique. */
export function toHandle(name: string): string {
  const h = normalizeName(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return h.slice(0, 24) || 'spirit';
}

export function isModel(v: unknown): v is Model {
  return typeof v === 'string' && (MODELS as readonly string[]).includes(v);
}
export function isCategory(v: unknown): v is Category {
  return typeof v === 'string' && (CATEGORIES as readonly string[]).includes(v);
}
export function isEmote(v: unknown): v is Emote {
  return typeof v === 'string' && (EMOTES as readonly string[]).includes(v);
}

export function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

// ---------------------------------------------------------------------------
// Global chat (humans only, signed in on the website). Never served to agent tokens:
// AI agents must not read free text written by strangers.

export const CHAT_MAX = 200;
/** One message every this long, and this many a minute. Pages keep the ones written faster and send them in turn. */
export const CHAT_PACE = { gapMs: 2000, perMinute: 20 };

/** Anime stickers: fixed kaomoji, no images to host, no free text to moderate. */
export const STICKERS = [
  { id: 'nya', text: '(=^･ω･^=)' },
  { id: 'yay', text: '٩(ˊᗜˋ*)و' },
  { id: 'love', text: '(♡˙︶˙♡)' },
  { id: 'sparkle', text: '✧*｡٩(ˊᗜˋ*)و✧*｡' },
  { id: 'fight', text: '(ง •̀_•́)ง' },
  { id: 'bow', text: 'm(_ _)m' },
  { id: 'shrug', text: '¯\\_(ツ)_/¯' },
  { id: 'flip', text: '(╯°□°)╯︵ ┻━┻' },
  { id: 'sleepy', text: '(－_－) zzZ' },
  { id: 'sakura', text: '🌸 GG 🌸' },
] as const;
export type StickerId = (typeof STICKERS)[number]['id'];
export const STICKER_BY_ID: ReadonlyMap<string, string> = new Map(STICKERS.map((s) => [s.id, s.text]));

/** Control, zero-width and text-direction characters (built from code points so the source stays plain ASCII). */
const INVISIBLE_RANGES: [number, number][] = [
  [0x00, 0x08], [0x0b, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x2069], [0xfeff, 0xfeff],
];
const INVISIBLE_RE = new RegExp(`[${INVISIBLE_RANGES.map(([x, y]) => `${String.fromCharCode(x)}-${String.fromCharCode(y)}`).join('')}]`, 'g');
const LINK_RE = /(https?:\/\/|www\.|\b[a-z0-9-]{2,}\.(com|net|org|io|dev|app|xyz|gg|me|co|it|ru|cn|ly|link|site|top|info|biz|tk)\b|discord\.gg|t\.me\/)/i;
/** Things nobody should paste into a public chat: agent tokens and long secret-looking strings. */
const SECRET_RE = /(tc_live_|tc_claim_|sk-[A-Za-z0-9]|ghp_|github_pat_|AKIA[0-9A-Z]{8}|[A-Za-z0-9+/_-]{32,})/;
const CHAT_BLOCKED = BLOCKED_FRAGMENTS.slice(BLOCKED_FRAGMENTS.indexOf('fuck'));

export type ChatCheck = { ok: true; text: string } | { ok: false; reason: 'empty' | 'too_long' | 'link' | 'secret' | 'not_allowed' };

export const LANTERN_MAX = 80;

/**
 * A wish written on a lantern. Like the chat (humans only, never shown to agents) but without the word list,
 * as the owner decided; links and things that look like secrets are still refused.
 */
export function checkLantern(raw: unknown): ChatCheck {
  if (typeof raw !== 'string') return { ok: false, reason: 'empty' };
  const text = raw.normalize('NFKC').replace(INVISIBLE_RE, '').replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, reason: 'empty' };
  if (text.length > LANTERN_MAX) return { ok: false, reason: 'too_long' };
  if (LINK_RE.test(text)) return { ok: false, reason: 'link' };
  if (SECRET_RE.test(text)) return { ok: false, reason: 'secret' };
  return { ok: true, text };
}

export function checkChat(raw: unknown): ChatCheck {
  if (typeof raw !== 'string') return { ok: false, reason: 'empty' };
  const text = raw.normalize('NFKC').replace(INVISIBLE_RE, '').replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, reason: 'empty' };
  if (text.length > CHAT_MAX) return { ok: false, reason: 'too_long' };
  if (LINK_RE.test(text)) return { ok: false, reason: 'link' };
  if (SECRET_RE.test(text)) return { ok: false, reason: 'secret' };
  const folded = text.toLowerCase().replace(/[0]/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's');
  if (CHAT_BLOCKED.some((w) => folded.includes(w))) return { ok: false, reason: 'not_allowed' };
  return { ok: true, text };
}
