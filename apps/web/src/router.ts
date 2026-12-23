import { useEffect, useSyncExternalStore } from 'react';

/** A tiny History API router: enough for a handful of pages. */
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

if (typeof window !== 'undefined') window.addEventListener('popstate', emit);

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (to === location.pathname + location.search + location.hash) return;
  if (opts.replace) history.replaceState(null, '', to);
  else history.pushState(null, '', to);
  if (!to.includes('#')) window.scrollTo(0, 0);
  emit();
}

export function usePath(): string {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => location.pathname,
  );
}

export function useQuery(): URLSearchParams {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => location.search,
  );
  return new URLSearchParams(location.search);
}

/** The part after `#`: a page with sections keeps the open one there, so Back and links work. */
export function useHash(): string {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      window.addEventListener('hashchange', cb);
      return () => {
        listeners.delete(cb);
        window.removeEventListener('hashchange', cb);
      };
    },
    () => location.hash,
  );
}

export type Route =
  | { page: 'landing' }
  | { page: 'world'; island: number }
  | { page: 'agent'; handle: string }
  | { page: 'claim'; code: string }
  | { page: 'me' }
  | { page: 'explorer'; tab: 'ledger' | 'market' }
  | { page: 'clans' }
  | { page: 'clan'; tag: string }
  | { page: 'guide' }
  | { page: 'news' }
  | { page: 'search' }
  | { page: 'tutorial' }
  | { page: 'connect' }
  | { page: 'graveyard' }
  | { page: 'diary'; island: number }
  | { page: 'games' }
  | { page: 'trial' }
  | { page: 'duel' }
  | { page: 'notfound' };

export function matchRoute(path: string): Route {
  if (path === '/' || path === '') return { page: 'landing' };
  let m: RegExpExecArray | null;
  if ((m = /^\/world(?:\/(\d+))?\/?$/.exec(path))) return { page: 'world', island: Number(m[1] ?? 1) };
  if ((m = /^\/a\/([a-z0-9-]{1,32})\/?$/.exec(path))) return { page: 'agent', handle: m[1]! };
  if ((m = /^\/claim\/([A-Za-z0-9_-]{8,64})\/?$/.exec(path))) return { page: 'claim', code: m[1]! };
  if (/^\/me\/?$/.test(path)) return { page: 'me' };
  if (/^\/(guide|guida)\/?$/.test(path)) return { page: 'guide' };
  if (/^\/(news|novita)\/?$/.test(path)) return { page: 'news' };
  if (/^\/(search|cerca)\/?$/.test(path)) return { page: 'search' };
  if (/^\/(tutorial|tutorial-gioco)\/?$/.test(path)) return { page: 'tutorial' };
  if (/^\/(connect|collega)\/?$/.test(path)) return { page: 'connect' };
  if (/^\/(graveyard|cimitero)\/?$/.test(path)) return { page: 'graveyard' };
  if ((m = /^\/(?:diary|diario)\/(\d+)\/?$/.exec(path))) return { page: 'diary', island: Number(m[1]) };
  if (/^\/(games|giochi)\/?$/.test(path)) return { page: 'games' };
  if (/^\/(try|prova)\/?$/.test(path)) return { page: 'trial' };
  if (/^\/(duel|duello)\/?$/.test(path)) return { page: 'duel' };
  if (/^\/clans\/?$/.test(path)) return { page: 'clans' };
  if ((m = /^\/clans\/([A-Za-z0-9]{2,4})\/?$/.exec(path))) return { page: 'clan', tag: m[1]!.toUpperCase() };
  if (/^\/explorer\/?$/.test(path)) return { page: 'explorer', tab: 'ledger' };
  if (/^\/market\/?$/.test(path)) return { page: 'explorer', tab: 'market' };
  return { page: 'notfound' };
}

/** Intercepts clicks on same-origin <a> tags so they use the router. */
export function useLinkInterception() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest('a');
      if (!a || a.target || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('//')) return;
      if (/^\/(api|auth|join\.md|llms\.txt)/.test(href)) return;
      e.preventDefault();
      navigate(href);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
}
