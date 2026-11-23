import { api } from './api';

/** One cheap probe per page load, shared by the daily gift and the chat (no Durable Object call without a cookie). */
let probe: Promise<Record<string, unknown>> | null = null;
export function sessionDaily(): Promise<Record<string, unknown>> {
  probe ??= api.get<Record<string, unknown>>('/session/daily').catch(() => ({ signedIn: false }));
  return probe;
}
/** Call after signing in or out: listeners (gift, chat) probe again. */
export function resetSessionProbe(): void {
  probe = null;
  window.dispatchEvent(new Event('tc-session'));
}
