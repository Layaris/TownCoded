import { ApiError } from './api';
import type { Dict } from './words/en';

/** Why something could not be done, in the language of the page: first in the words of that place (`own`). A refusal nobody translated keeps the words of the server. When no answer came at all, it says so. */
export const whyNot = (e: unknown, t: Dict, own?: Record<string, string>): string =>
  !(e instanceof ApiError) || (e.status >= 502 && e.code === 'error') ? t.common.failed : own?.[e.code] ?? t.tradeErrors[e.code] ?? e.message;
