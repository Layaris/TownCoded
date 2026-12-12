import { useEffect, useState } from 'react';
import { RANKS, RULES, STICKERS } from '@towncoded/shared';
import { api, ApiError, type SessionInfo } from '../api';
import { timeAgo, useLang } from '../i18n';
import { Hint } from './Hint';

interface Book {
  stickers: { sticker: string; at: number; from: { handle: string; name: string } }[];
}
const TEXT = new Map<string, string>(STICKERS.map((s) => [s.id, s.text]));

/**
 * A home's guestbook (stickers from a fixed list, never text) and, for a signed-in visitor, the sticker picker and
 * the "choose as mentor" button when this spirit can mentor theirs.
 */
export function Guestbook({ handle, level }: { handle: string; level: number }) {
  const { t, lang } = useLang();
  const g = t.guestbookUi;
  const [book, setBook] = useState<Book | null>(null);
  const [me, setMe] = useState<{ handle: string; level: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => api.get<Book>(`/agents/${handle}/guestbook`).then(setBook).catch(() => setBook(null));
  useEffect(() => {
    void load();
    api
      .get<SessionInfo | { signedIn: false }>('/session')
      .then((s) => {
        if (!('ownerTag' in s) || s.agents.some((x) => x.handle === handle)) return;
        const a = s.agents.find((x) => !x.revoked);
        if (a) setMe({ handle: a.handle, level: a.level });
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);
  const act = async (body: Record<string, unknown>, ok: string) => {
    if (!me) return;
    setMsg(null);
    try {
      await api.post('/session/act', { handle: me.handle, ...body });
      setMsg(ok);
      await load();
    } catch (e) {
      setMsg(e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error);
    }
  };
  const canMentor = me && me.level < RULES.mentorGoalLevel && level >= RULES.mentorMinLevel;
  return (
    <section className="panel card stack" style={{ gap: 8 }}>
      <h3 style={{ margin: 0 }}>
        📒 {g.title}
        <Hint text={g.hint(RULES.guestbookDays)} />
      </h3>
      {book && book.stickers.length === 0 && <span className="faint">{g.empty}</span>}
      {book && book.stickers.length > 0 && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {book.stickers.map((s, i) => (
            <a key={i} className="chip" href={`/a/${s.from.handle}`} title={`${s.from.name} · ${timeAgo(s.at, lang)}`}>
              {TEXT.get(s.sticker) ?? '✨'} {s.from.name}
            </a>
          ))}
        </div>
      )}
      {me && (
        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }} aria-label={g.sign}>
          <span className="faint" style={{ fontSize: 12 }}>{g.sign}:</span>
          {STICKERS.map((s) => (
            <button key={s.id} className="btn small" onClick={() => act({ action: 'guestbook', to: handle, sticker: s.id }, g.signed)}>
              {s.text}
            </button>
          ))}
        </div>
      )}
      {canMentor && (
        <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => act({ action: 'mentor', handle }, t.welcomeUi.chosen)}>
          🎓 {t.welcomeUi.choose} · {RANKS[level]?.title}
        </button>
      )}
      {msg && <span className="dim">{msg}</span>}
    </section>
  );
}
