import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { STICKER_BY_ID } from '@towncoded/shared';
import { timeAgo, useLang } from '../i18n';
import type { ChatMessage } from './ChatDock';
import { WalkSign } from './WalkSign';
import './chat.css';

/** Pixels from the end that still count as "reading the last ones". */
const NEAR_END = 48;
/** Messages of one person this close together read as one: the name is written once. */
const TOGETHER_MS = 5 * 60_000;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Props {
  msgs: ChatMessage[];
  /** Written here and still on their way. */
  waiting: { n: number; words: string }[];
  you: string;
  walking: boolean;
  onRemove: (id: number) => void;
  onReport: (id: number) => void;
  onBlock: (tag: string) => void;
}

/**
 * The messages. They glide to the newest one only while the reader is already at the end: who scrolled up to read
 * stays where they are, and a small button says how many came meanwhile.
 */
export function ChatList({ msgs, waiting, you, walking, onRemove, onReport, onBlock }: Props) {
  const { t, lang } = useLang();
  const c = t.chat;
  const list = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const lastId = msgs.at(-1)?.id ?? 0;
  const known = useRef(lastId);
  /** The newest one when the list appeared: only those after it make an entrance (one's own made it while it was waiting). */
  const [opened, setOpened] = useState(lastId);
  const [fresh, setFresh] = useState(0);
  const [away, setAway] = useState(false);

  const toEnd = (smooth: boolean) => {
    const el = list.current;
    if (!el) return;
    atEnd.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && !calm() ? 'smooth' : 'instant' });
    setFresh(0);
    setAway(false);
  };

  useLayoutEffect(() => {
    const before = known.current;
    known.current = Math.max(before, lastId);
    if (!before) {
      // The history has just come: no show for what was said before.
      setOpened(lastId);
      toEnd(false);
      return;
    }
    const came = msgs.filter((m) => m.id > before);
    if (!came.length) return;
    if (atEnd.current || came.some((m) => m.tag === you)) toEnd(true);
    else setFresh((n) => n + came.length);
  }, [msgs, you]);

  // What this person has just written is always shown.
  const mine = waiting.length;
  useLayoutEffect(() => {
    if (mine) toEnd(true);
  }, [mine]);

  // The keyboard of a phone, or a longer line to write, changes the room: the last words stay in sight.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    toEnd(false);
    const room = new ResizeObserver(() => {
      if (atEnd.current) el.scrollTo({ top: el.scrollHeight, behavior: 'instant' });
    });
    room.observe(el);
    return () => room.disconnect();
  }, []);

  const height = useRef(0);
  const onScroll = () => {
    const el = list.current;
    if (!el) return;
    const left = el.scrollHeight - el.scrollTop - el.clientHeight;
    // While it glides to a message that has just come the end is far for a moment: that is not the reader leaving.
    const up = el.scrollTop < height.current - 1;
    height.current = el.scrollTop;
    if (left < NEAR_END) atEnd.current = true;
    else if (up) atEnd.current = false;
    el.dataset.up = String(el.scrollTop > 4);
    setAway(!atEnd.current);
    if (atEnd.current) setFresh(0);
  };

  return (
    <div className="chat-scroll">
      <div className="chat-list" ref={list} onScroll={onScroll} role="log" aria-label={c.title} tabIndex={0}>
        {msgs.length === 0 && !walking && <p className="faint chat-empty">{c.empty}</p>}
        {msgs.map((m, i) => {
          const last = msgs[i - 1];
          const joined = !!last && last.tag === m.tag && last.handle === m.handle && m.at - last.at < TOGETHER_MS;
          const mine = m.tag === you;
          return (
            <div key={m.id} className={`chat-msg${mine ? ' mine' : ''}${joined ? ' joined' : ''}${m.id > opened && !mine ? ' came' : ''}${m.sticker ? ' stuck' : ''}`}>
              <div className="row chat-meta">
                {walking ? <b>{m.name}</b> : <a href={`/a/${m.handle}`}>{m.name}</a>}
                <time className="faint">{timeAgo(m.at, lang)}</time>
                <span className="chat-actions">
                  {mine ? (
                    <button type="button" onClick={() => onRemove(m.id)} title={c.delete} aria-label={c.delete}>
                      <WalkSign of="bin" />
                    </button>
                  ) : (
                    <>
                      <button type="button" onClick={() => onReport(m.id)} title={c.report} aria-label={c.report}>
                        <WalkSign of="flag" />
                      </button>
                      <button type="button" onClick={() => onBlock(m.tag)} title={c.block} aria-label={c.block}>
                        <WalkSign of="block" />
                      </button>
                    </>
                  )}
                </span>
              </div>
              {m.sticker ? <div className="chat-sticker">{STICKER_BY_ID.get(m.sticker)}</div> : <div className="chat-text">{m.text}</div>}
            </div>
          );
        })}
        {waiting.map((m) => (
          <div key={`w${m.n}`} className="chat-msg mine came chat-waiting">
            <div className="chat-text">{m.words}</div>
          </div>
        ))}
      </div>
      {away && (
        // Pressed with a mouse or a finger it must not take the line to write out of focus.
        <button type="button" className={`chat-down${fresh ? ' fresh' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => toEnd(true)} aria-label={fresh ? c.fresh(fresh) : c.latest}>
          {fresh > 0 && <span>{c.fresh(fresh)}</span>}
          <WalkSign of="down" />
        </button>
      )}
    </div>
  );
}
