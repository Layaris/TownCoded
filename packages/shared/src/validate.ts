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
