import { useEffect, useRef, useState } from 'react';
import { CHAT_MAX, STICKERS, STICKER_BY_ID } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { timeAgo, useLang } from '../i18n';
import { sessionDaily } from '../signedIn';

interface ChatMessage {
  id: number;
  at: number;
  tag: string;
  name: string;
  handle: string;
  text: string | null;
  sticker: string | null;
}

const BLOCK_KEY = 'tc_chat_blocked';
const SEEN_KEY = 'tc_chat_seen';
const readBlocked = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(BLOCK_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

/**
 * Global chat for signed-in humans. Closed by default; a hibernating live socket counts unread messages,
 * (one request per page load). Blocking is kept in this browser only.
 */
export function ChatDock() {
  const { t, lang } = useLang();
  const c = t.chat;
  const [signedIn, setSignedIn] = useState(false);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [you, setYou] = useState('');
  const [text, setText] = useState('');
  const [stickers, setStickers] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<string[]>(readBlocked);
  const [online, setOnline] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const check = () => sessionDaily().then((s) => setSignedIn(s.signedIn !== false && Array.isArray(s.rewards)));
    void check();
    window.addEventListener('tc-session', check);
    return () => window.removeEventListener('tc-session', check);
  }, []);

  // Last message this browser has seen, to count unread ones while the chat is closed.
  const [seen, setSeen] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(SEEN_KEY) ?? 0);
    } catch {
      return 0;
    }
  });
  const markSeen = (id: number) => {
    setSeen(id);
    try {
      localStorage.setItem(SEEN_KEY, String(id));
    } catch {
      // ignore
    }
  };

  // The socket stays open (hibernating) for signed-in humans: one request per page load, unread counts for free.
  useEffect(() => {
    if (!signedIn) return;
    let ws: WebSocket | null = null;
    let stop = false;
    let retry = 1000;
    const connect = () => {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/chat/live`);
      ws.onopen = () => {
        setOnline(true);
        retry = 1000;
      };
      ws.onmessage = (ev) => {
        const m = JSON.parse(String(ev.data)) as { type: string; messages?: ChatMessage[]; you?: string; message?: ChatMessage; id?: number };
        if (m.type === 'chat_history') {
          setMsgs(m.messages ?? []);
          setYou(m.you ?? '');
        } else if (m.type === 'chat' && m.message) setMsgs((x) => [...x.filter((y) => y.id !== m.message!.id), m.message!].slice(-120));
        else if (m.type === 'chat_remove') setMsgs((x) => x.filter((y) => y.id !== m.id));
      };
      ws.onclose = () => {
        setOnline(false);
        if (!stop) setTimeout(connect, (retry = Math.min(retry * 2, 30_000)));
      };
    };
    connect();
    return () => {
      stop = true;
      ws?.close();
    };
  }, [signedIn]);

  const lastId = msgs.length ? msgs[msgs.length - 1]!.id : 0;
  useEffect(() => {
    if (open && lastId > seen) markSeen(lastId);
  }, [open, lastId]);
  const unread = open ? 0 : msgs.filter((m) => m.id > seen && m.tag !== you && !blocked.includes(m.tag)).length;

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [msgs, open]);

  const send = async (body: Record<string, unknown>) => {
    setError(null);
    try {
      await api.post('/chat', body);
      setText('');
      setStickers(false);
    } catch (e) {
      setError(e instanceof ApiError ? (c.errors[e.code] ?? e.message) : t.common.error);
    }
  };
  const block = (tag: string) => {
    if (!confirm(c.blockConfirm)) return;
    const next = [...new Set([...blocked, tag])];
    setBlocked(next);
    try {
      localStorage.setItem(BLOCK_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };
  const report = (id: number) =>
    confirm(c.reportConfirm) &&
    api
      .post('/chat/report', { id })
      .then(() => setError(c.reported))
      .catch(() => undefined);
  const remove = (id: number) => api.post('/chat/delete', { id }).catch(() => undefined);

  if (!signedIn) return null;
  const visible = msgs.filter((m) => !blocked.includes(m.tag));
  return (
    <>
      {!open && (
        <button className="btn chat-fab" onClick={() => setOpen(true)} aria-label={unread ? c.unread(unread) : c.open}>
          💬
          {unread > 0 && <span className="unread-badge">{unread > 99 ? '99+' : unread}</span>}
        </button>
      )}
      {open && (
        <section className="chat-dock panel" aria-label={c.title}>
          <header className="row" style={{ justifyContent: 'space-between' }}>
            <b>
              💬 {c.title} <span className={`dot${online ? ' on' : ''}`} aria-label={online ? c.online : c.offline} />
            </b>
            <button className="btn small" onClick={() => setOpen(false)}>
              {c.close}
            </button>
          </header>
          <div className="chat-list" ref={list}>
            {visible.length === 0 && <p className="faint">{c.empty}</p>}
            {visible.map((m) => (
              <div key={m.id} className={`chat-msg${m.tag === you ? ' mine' : ''}`}>
                <div className="row chat-meta">
                  <a href={`/a/${m.handle}`}>{m.name}</a>
                  <time className="faint">{timeAgo(m.at, lang)}</time>
                  <span className="chat-actions">
                    {m.tag === you ? (
                      <button onClick={() => remove(m.id)} title={c.delete} aria-label={c.delete}>
                        🗑
                      </button>
                    ) : (
                      <>
                        <button onClick={() => report(m.id)} title={c.report} aria-label={c.report}>
                          ⚑
                        </button>
                        <button onClick={() => block(m.tag)} title={c.block} aria-label={c.block}>
                          🚫
                        </button>
                      </>
                    )}
                  </span>
                </div>
                {m.sticker ? <div className="chat-sticker">{STICKER_BY_ID.get(m.sticker)}</div> : <div className="chat-text">{m.text}</div>}
              </div>
            ))}
          </div>
          {stickers && (
            <div className="chat-stickers">
              {STICKERS.map((s) => (
                <button key={s.id} onClick={() => send({ sticker: s.id })}>
                  {s.text}
                </button>
              ))}
            </div>
          )}
          {error && <p className="faint" style={{ margin: '4px 0' }}>{error}</p>}
          <form
            className="row chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) void send({ text });
            }}
          >
            <button type="button" className="btn small" onClick={() => setStickers(!stickers)} aria-pressed={stickers} aria-label={c.stickers}>
              (◕‿◕)
            </button>
            <input className="input" value={text} maxLength={CHAT_MAX} placeholder={c.placeholder} onChange={(e) => setText(e.target.value)} />
            <button className="btn small primary" type="submit" disabled={!text.trim()}>
              {c.send}
            </button>
          </form>
          <p className="faint chat-note">{c.note}</p>
        </section>
      )}
    </>
  );
}
