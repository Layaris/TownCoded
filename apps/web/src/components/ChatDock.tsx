import { GameIcon } from './GameIcon';
import { createPortal, flushSync } from 'react-dom';
import { askConfirm } from './ConfirmHost';
import { useEffect, useRef, useState } from 'react';
import { CHAT_MAX, CHAT_PACE, STICKERS, STICKER_BY_ID } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { timeAgo, useLang } from '../i18n';
import { sessionDaily } from '../signedIn';
import { hush, say } from '../three/speech';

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
/** Keep-alive ping interval for the chat socket (same as the world socket). */
const PING_MS = 50_000;
/** A message refused because it came too soon is tried again this many times. */
const TRIES = 3;
const onTouch = () => matchMedia('(any-pointer: coarse)').matches;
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
export function ChatDock({ inToolbar = false, inBar = false, walking = false }: {
  /** The top bar of the island. */
  inToolbar?: boolean;
  /** The top bar of every other page: the button stays there while the chat is open. */
  inBar?: boolean;
  /** The human is steering their spirit: a small chat stays on the island, Enter goes in and out of it. */
  walking?: boolean;
}) {
  const { t, lang } = useLang();
  const c = t.chat;
  const [signedIn, setSignedIn] = useState(false);
  const [opened, setOpen] = useState(false);
  // On a phone the walk needs the screen: there the chat is a round button until it is tapped.
  const [folded, setFolded] = useState(onTouch);
  const open = opened || (walking && !folded);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [you, setYou] = useState('');
  const [text, setText] = useState('');
  const [stickers, setStickers] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Written and not gone yet: the server takes one message at a time, the next ones wait here for their turn. */
  const [waiting, setWaiting] = useState<{ n: number; words: string }[]>([]);
  const queue = useRef({ n: 0, last: 0, tail: Promise.resolve() });
  const [blocked, setBlocked] = useState<string[]>(readBlocked);
  const [online, setOnline] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const muted = useRef(blocked);
  muted.current = blocked;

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

  /** New messages also float over the spirit that wrote them (not the history: those were said before). */
  const hear = (m: ChatMessage) => {
    addMessage(m);
    const words = m.sticker ? STICKER_BY_ID.get(m.sticker) : m.text;
    if (words && !muted.current.includes(m.tag)) say(m.handle, { id: m.id, text: words });
  };
  const addMessage = (m: ChatMessage) => setMsgs((x) => [...x.filter((y) => y.id !== m.id), m].sort((a, b) => a.id - b.id).slice(-120));
  // Reconnects the live socket on demand (opening the chat), e.g. after another tab took its place.
  const reconnect = useRef<() => void>(() => undefined);

  // The socket stays open (hibernating) for signed-in humans: one request per page load, unread counts for free.
  // A keep-alive ping (answered by the runtime without waking the world) shows when the socket died silently
  // (a phone that slept, a dropped network): without it the chat looked open but showed nothing new.
  useEffect(() => {
    if (!signedIn) return;
    let ws: WebSocket | null = null;
    let stop = false;
    let retry = 1000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let lastHeard = 0;
    const drop = () => {
      clearInterval(ping);
      if (!ws) return;
      ws.onclose = ws.onmessage = ws.onopen = null;
      ws.close();
      ws = null;
      setOnline(false);
    };
    const connect = () => {
      clearTimeout(timer);
      drop();
      if (stop) return;
      const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/chat/live`);
      ws = sock;
      sock.onopen = () => {
        setOnline(true);
        retry = 1000;
        lastHeard = Date.now();
        ping = setInterval(() => {
          // No answer to the last ping: the socket is dead even if the browser has not noticed.
          if (Date.now() - lastHeard > 2 * PING_MS) return connect();
          if (sock.readyState === WebSocket.OPEN) sock.send('ping');
        }, PING_MS);
      };
      sock.onmessage = (ev) => {
        lastHeard = Date.now();
        if (ev.data === 'pong') return;
        let m: { type: string; messages?: ChatMessage[]; you?: string; message?: ChatMessage; id?: number };
        try {
          m = JSON.parse(String(ev.data)) as typeof m;
        } catch {
          return;
        }
        if (m.type === 'chat_history') {
          setMsgs(m.messages ?? []);
          setYou(m.you ?? '');
        } else if (m.type === 'chat' && m.message) hear(m.message);
        else if (m.type === 'notice') window.dispatchEvent(new Event('tc-notice'));
        else if (m.type === 'games') window.dispatchEvent(new Event('tc-games'));
        else if (m.type === 'fight_ask' || m.type === 'fight_answer' || m.type === 'fight_xp' || m.type === 'fight_class') window.dispatchEvent(new CustomEvent('tc-fight', { detail: m }));
        else if (m.type === 'game_call') window.dispatchEvent(new CustomEvent('tc-game', { detail: m }));
        else if (m.type === 'carry_ask' || m.type === 'carry_no' || m.type === 'friend_here') window.dispatchEvent(new CustomEvent('tc-company', { detail: m }));
        else if (m.type === 'caught' || m.type === 'line_no' || m.type === 'dug' || m.type === 'sniff') window.dispatchEvent(new CustomEvent('tc-shore', { detail: m }));
        else if (m.type === 'chat_remove') {
          hush((s) => s.id === m.id);
          setMsgs((x) => x.filter((y) => y.id !== m.id));
        }
      };
      sock.onclose = (ev) => {
        clearInterval(ping);
        if (ws !== sock) return;
        ws = null;
        setOnline(false);
        // 4000: a newer tab of this human took the place; reconnect only when this chat is opened again.
        if (!stop && ev.code !== 4000) timer = setTimeout(connect, (retry = Math.min(retry * 2, 30_000)));
      };
    };
    reconnect.current = () => {
      if (!ws) connect();
    };
    // Back on the tab after a long while (timers sleep in hidden tabs): a fresh socket brings the missed messages.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && ws && Date.now() - lastHeard > 2 * PING_MS) connect();
    };
    document.addEventListener('visibilitychange', onVisible);
    connect();
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      drop();
      reconnect.current = () => undefined;
    };
  }, [signedIn]);

  // Opening the chat without a live socket: load the messages over HTTP and try the socket again.
  useEffect(() => {
    if (!open || online || !signedIn) return;
    reconnect.current();
    api
      .get<{ you?: string; messages?: ChatMessage[] }>('/chat')
      .then((r) => {
        if (!r.messages) return;
        setMsgs((x) => [...new Map([...r.messages!, ...x].map((m) => [m.id, m])).values()].sort((a, b) => a.id - b.id).slice(-120));
        if (r.you) setYou(r.you);
      })
      .catch(() => undefined);
  }, [open, signedIn]);

  const lastId = msgs.length ? msgs[msgs.length - 1]!.id : 0;
  useEffect(() => {
    if (open && lastId > seen) markSeen(lastId);
  }, [open, lastId]);
  const unread = open ? 0 : msgs.filter((m) => m.id > seen && m.tag !== you && !blocked.includes(m.tag)).length;

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [msgs, waiting, open]);

  // Enter opens the line to write, wherever the spirit is.
  useEffect(() => {
    if (!walking) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as Element).closest?.('input,select,textarea,button,a,[role=dialog]:not(.walk-hud)')) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [walking]);
  /** The keys go back to the spirit. */
  const backToWalk = () => {
    input.current?.blur();
    document.querySelector<HTMLElement>('.walk-hud')?.focus({ preventScroll: true });
  };

  // A duel or a game begins: on a phone the open chat makes room, unless somebody is writing.
  useEffect(() => {
    const fold = () => onTouch() && document.activeElement !== input.current && setFolded(true);
    window.addEventListener('tc-chat-fold', fold);
    return () => window.removeEventListener('tc-chat-fold', fold);
  }, []);

  const send = (body: { text: string } | { sticker: string }) => {
    setError(null);
    setText('');
    setStickers(false);
    const q = queue.current;
    const mine = { n: ++q.n, words: 'text' in body ? body.text : STICKER_BY_ID.get(body.sticker) ?? '' };
    setWaiting((w) => [...w, mine]);
    q.tail = q.tail.then(async () => {
      for (let left = TRIES; ; left--) {
        const early = q.last + CHAT_PACE.gapMs + 80 - Date.now();
        if (early > 0) await new Promise((r) => setTimeout(r, early));
        q.last = Date.now();
        try {
          // Shown at once from the answer: the live socket echo is only a bonus (same id, no duplicate).
          const m = await api.post<ChatMessage>('/chat', body);
          q.last = Date.now();
          hear(m);
          setYou((y) => y || m.tag);
        } catch (e) {
          // Another tab of the same human wrote a moment ago: its turn comes.
          if (e instanceof ApiError && e.code === 'slow_down' && left > 1) continue;
          setError(e instanceof ApiError ? (c.errors[e.code] ?? e.message) : t.common.error);
          // Never lose what was written.
          if ('text' in body) setText((now) => now || body.text);
        }
        break;
      }
      setWaiting((w) => w.filter((x) => x !== mine));
    });
  };
  const block = async (tag: string) => {
    if (!await askConfirm(c.blockConfirm)) return;
    const next = [...new Set([...blocked, tag])];
    setBlocked(next);
    hush((s) => msgs.some((m) => m.id === s.id && m.tag === tag));
    try {
      localStorage.setItem(BLOCK_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };
  const report = async (id: number) =>
    (await askConfirm(c.reportConfirm)) &&
    api
      .post('/chat/report', { id })
      .then(() => setError(c.reported))
      .catch(() => undefined);
  const remove = (id: number) => api.post('/chat/delete', { id }).catch(() => undefined);

  const visible = msgs.filter((m) => !blocked.includes(m.tag));
  const fab = (inToolbar || inBar || !open) && (
    <button
      type="button"
      className={inToolbar ? 'btn island-chat-trigger' : 'btn chat-fab'}
      onClick={() => setOpen((value) => !value)}
      aria-expanded={open}
      aria-controls={open ? 'towncoded-chat' : undefined}
      aria-label={open ? c.close : unread ? c.unread(unread) : c.open}
      title={open ? c.close : c.open}
    >
      {inToolbar ? <span className="island-chat-icon" aria-hidden="true" /> : <GameIcon name="chat" />}
      <span className={inToolbar ? 'island-chat-label' : 'chat-fab-text'}>{c.label}</span>
      {unread > 0 && <span className="unread-badge">{unread > 99 ? '99+' : unread}</span>}
    </button>
  );
  const panel = (content: React.ReactNode) => inToolbar ? createPortal(content, document.body) : content;
  const dockClass = `chat-dock panel${walking ? ' walk-chat' : inToolbar ? ' island-chat-dock' : ''}`;
  // Signed out the button stays: hiding it made players think the chat was gone. It explains how to join instead.
  if (!signedIn)
    return (
      <>
        {fab}
        {opened && !walking && panel(
          <section id="towncoded-chat" className={`${dockClass} chat-dock-guest`} aria-label={c.title}>
            <header className="row" style={{ justifyContent: 'space-between' }}>
              <b><GameIcon name="chat"/> {c.title}</b>
              <button className="btn small" onClick={() => setOpen(false)}>
                {c.close}
              </button>
            </header>
            <div className="chat-signin">
              <p>{c.signIn}</p>
              <a className="btn primary" href="/me">
                {c.signInCta}
              </a>
              <p className="faint chat-note">{c.note}</p>
            </div>
          </section>
        )}
      </>
    );
  return (
    <>
      {fab}
      {walking && folded && panel(
        <button type="button" className="walk-talk" onClick={() => {
          // Drawn now, so that the same tap can open the keyboard.
          flushSync(() => setFolded(false));
          input.current?.focus();
        }} aria-label={unread ? c.unread(unread) : c.open}>
          <span className="island-chat-icon" aria-hidden="true" />
          {unread > 0 && <span className="unread-badge">{unread > 99 ? '99+' : unread}</span>}
        </button>
      )}
      {open && panel(
        <section id="towncoded-chat" className={dockClass} aria-label={c.title}>
          {walking && onTouch() && (
            <button type="button" className="walk-fold" onClick={() => setFolded(true)} aria-label={c.close}>✕</button>
          )}
          {!walking && <header className="row" style={{ justifyContent: 'space-between' }}>
            <b>
              <GameIcon name="chat"/> {c.title} <span className={`dot${online ? ' on' : ''}`} aria-label={online ? c.online : c.offline} />
            </b>
            <button className="btn small" onClick={() => setOpen(false)}>
              {c.close}
            </button>
          </header>}
          <div className="chat-list" ref={list}>
            {visible.length === 0 && !walking && <p className="faint">{c.empty}</p>}
            {visible.map((m) => (
              <div key={m.id} className={`chat-msg${m.tag === you ? ' mine' : ''}`}>
                <div className="row chat-meta">
                  {walking ? <b>{m.name}</b> : <a href={`/a/${m.handle}`}>{m.name}</a>}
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
            {waiting.map((m) => <div key={`w${m.n}`} className="chat-msg mine chat-waiting"><div className="chat-text">{m.words}</div></div>)}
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
              if (text.trim()) send({ text });
              if (!walking) return;
              backToWalk();
              // On a phone the hands need the screen back.
              if (onTouch() && document.querySelector('.walk-hud:is([data-fight=true],[data-game])')) setFolded(true);
            }}
          >
            <button type="button" className="btn small" onClick={() => setStickers(!stickers)} aria-pressed={stickers} aria-label={c.stickers}>
              (◕‿◕)
            </button>
            <input
              className="input"
              ref={input}
              value={text}
              maxLength={CHAT_MAX}
              placeholder={walking && !onTouch() ? c.enter : c.placeholder}
              enterKeyHint="send"
              autoComplete="off"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (walking && e.key === 'Escape' && !e.nativeEvent.isComposing) backToWalk();
              }}
            />
            <button className="btn small primary" type="submit" disabled={!text.trim()} /* The line keeps the focus: losing it moves the button away from the finger. */ onMouseDown={(e) => e.preventDefault()}>
              {c.send}
            </button>
          </form>
          {!walking && <p className="faint chat-note">{c.note}</p>}
        </section>
      )}
    </>
  );
}
