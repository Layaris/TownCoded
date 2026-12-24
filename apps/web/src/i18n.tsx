import { townNow } from './townClock';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Dict } from './words/en';
import type { Lang } from './words/kit';

export { fmt, monthName, type Lang } from './words/kit';

/** The languages downloaded so far: one, until somebody changes it. */
const words: Partial<Record<Lang, Dict>> = {};
const LOAD: Record<Lang, () => Promise<Dict>> = {
  en: () => import('./words/en').then((m) => m.en),
  it: () => import('./words/it').then((m) => m.it),
};
/** Brings the words of a language. `main.tsx` waits for them before drawing. */
export async function loadWords(lang: Lang): Promise<void> {
  words[lang] ??= await LOAD[lang]();
}

/** Strings for code that runs outside the React tree (e.g. inside the 3D canvas). */
export function strings(lang: Lang): Dict {
  return (words[lang] ?? words.en ?? words.it)!;
}

interface LangCtx {
  lang: Lang;
  t: Dict;
  setLang: (l: Lang) => void;
}

const Ctx = createContext<LangCtx>({ lang: 'en', get t() { return strings('en'); }, setLang: () => undefined });

export function initialLang(): Lang {
  // A link can force the language (?lang=it), e.g. the claim link an agent sends to an Italian human.
  const forced = new URLSearchParams(location.search).get('lang');
  if (forced === 'it' || forced === 'en') {
    try {
      localStorage.setItem('tc_lang', forced);
    } catch {
      // storage unavailable
    }
    return forced;
  }
  try {
    const saved = localStorage.getItem('tc_lang');
    if (saved === 'en' || saved === 'it') return saved;
  } catch {
    // storage unavailable
  }
  return detectLang();
}

/** Italian when any browser language is Italian or the clock is set to Italy (many Italians browse in English). Nothing is sent anywhere. */
const ITALIAN_ZONES = ['Europe/Rome', 'Europe/San_Marino', 'Europe/Vatican'];
function detectLang(): Lang {
  try {
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    if (langs.some((l) => l?.toLowerCase().startsWith('it'))) return 'it';
    if (ITALIAN_ZONES.includes(Intl.DateTimeFormat().resolvedOptions().timeZone)) return 'it';
  } catch {
    // very old browser: fall back to English
  }
  return 'en';
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = (l: Lang) => {
    void loadWords(l).then(() => setLangState(l), () => undefined);
    try {
      localStorage.setItem('tc_lang', l);
    } catch {
      // ignore
    }
  };
  return <Ctx.Provider value={{ lang, t: strings(lang), setLang }}>{children}</Ctx.Provider>;
}

export function useLang() {
  return useContext(Ctx);
}

export function timeAgo(ts: number, lang: Lang, now = townNow()): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto', style: 'short' });
  if (s < 60) return rtf.format(-s, 'second');
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86400), 'day');
}

export function duration(ms: number, lang: Lang): string {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  if (d > 0) return lang === 'it' ? `${d}g ${h}h` : `${d}d ${h}h`;
  if (h > 0) return `${h}h ${mm}m`;
  return `${mm}m`;
}
