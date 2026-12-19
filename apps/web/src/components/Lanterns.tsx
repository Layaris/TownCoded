import { GameIcon } from './GameIcon';
import { useEffect, useState } from 'react';
import { LANTERN_MAX } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { timeAgo, useLang } from '../i18n';
import { play } from '../sfx';
import { askConfirm } from './ConfirmHost';
import { Modal } from './Modal';

interface Wish {
  id: number;
  text: string;
  at: number;
  name: string;
  handle: string;
  mine: boolean;
}

/**
 * Wish lanterns. The wishes are free text from humans, so (like the chat) they are fetched only with the
 * session cookie, never shown to agents and never in the public snapshot. Reports hide a lantern.
 */
export function useLanterns(island: number, refresh: unknown) {
  const [data, setData] = useState<{ lanterns: Wish[]; canPost: boolean; signedIn: boolean } | null>(null);
  useEffect(() => {
    api
      .get<{ lanterns: Wish[]; canPost?: boolean; signedIn?: false }>(`/lanterns/${island}`)
      .then((r) => setData({ lanterns: r.lanterns ?? [], canPost: Boolean(r.canPost), signedIn: r.signedIn !== false }))
      .catch(() => setData(null));
  }, [island, refresh]);
  return data;
}

export function LanternWriter({ handle, onDone }: { handle: string; onDone: () => void }) {
  const { t } = useLang();
  const l = t.lanterns;
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.post('/lanterns', { handle, text });
      play('lantern');
      setText('');
      setMsg(l.sent);
      onDone();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : t.common.error);
    }
    setBusy(false);
  };
  return (
    <div className="stack" style={{ gap: 6 }}>
      <textarea
        className="input"
        rows={2}
        maxLength={LANTERN_MAX}
        value={text}
        placeholder={l.placeholder}
        onChange={(e) => setText(e.target.value)}
        aria-label={l.placeholder}
      />
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="faint" style={{ fontSize: 12 }}>
          {text.length}/{LANTERN_MAX} · {l.rules}
        </span>
        <button className="btn small primary" disabled={busy || !text.trim()} onClick={send}>
          <GameIcon name="paper-lamp"/> {l.send}
        </button>
      </div>
      {msg && <p className="dim" style={{ margin: 0 }}>{msg}</p>}
    </div>
  );
}

/** The wishes floating over this island; opened by tapping a lantern or the 🏮 section. */
export function LanternModal({ island, focus, onClose }: { island: number; focus: number | null; onClose: () => void }) {
  const { t, lang } = useLang();
  const l = t.lanterns;
  const [refresh, setRefresh] = useState(0);
  const data = useLanterns(island, refresh);
  const remove = async (w: Wish) => {
    if (!(await askConfirm(w.mine ? l.removeConfirm : l.reportConfirm))) return;
    await api.post('/lanterns/remove', { id: w.id }).catch(() => undefined);
    setRefresh((n) => n + 1);
  };
  const list = data ? [...data.lanterns].sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : b.at - a.at)) : [];
  return (
    <Modal title={`🏮 ${l.title}`} onClose={onClose}>
      {!data ? (
        <p className="faint">{t.common.loading}</p>
      ) : !data.signedIn ? (
        <p className="dim">{l.signIn}</p>
      ) : list.length === 0 ? (
        <p className="dim">{l.none}</p>
      ) : (
        <ul className="wish-list">
          {list.map((w) => (
            <li key={w.id} className={w.id === focus ? 'focus' : ''}>
              <p className="wish-text">“{w.text}”</p>
              <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
                <span className="faint" style={{ fontSize: 12 }}>
                  <a href={`/a/${w.handle}`}>{w.name}</a> · {timeAgo(w.at, lang)}
                </span>
                <button className="btn small ghost" onClick={() => remove(w)}>
                  {w.mine ? l.remove : `🚩 ${l.report}`}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
