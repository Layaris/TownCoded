import { useEffect, useState } from 'react';
import { RING_THEMES, RING_WORKS, type IslandView, type RingTheme, type RingVote as Vote } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { RingArt } from './RingArt';
import './ring-vote.css';

/** The vote for the character of the next ring of land. Everybody sees it; who has a plot here can choose. */
export function RingVote({ vote, work, me, mine: saved }: { vote: Vote; work: IslandView['work']; me: string | null; mine: RingTheme | null }) {
  const { t } = useLang();
  const r = t.ringVote;
  const [mine, setMine] = useState(saved);
  const [votes, setVotes] = useState(vote.votes);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  useEffect(() => setMine(saved), [saved]);
  useEffect(() => setVotes(vote.votes), [vote.votes]);
  const total = RING_THEMES.reduce((n, id) => n + votes[id], 0), most = Math.max(...RING_THEMES.map((id) => votes[id]));
  const ahead = RING_THEMES.filter((id) => most > 0 && votes[id] === most);
  const building = work && work.id === RING_WORKS[vote.ring - 1]?.id ? Math.floor((work.funded / work.cost) * 100) : null;
  const choose = async (theme: RingTheme) => {
    if (!me || busy || theme === mine) return;
    setBusy(true);
    setMsg(null);
    try {
      const done = await api.post<{ mine: RingTheme; votes: Vote['votes'] }>('/session/act', { handle: me, action: 'ringTheme', theme });
      setMine(done.mine);
      setVotes(done.votes);
      setMsg({ text: r.saved(r.names[done.mine]) });
    } catch (e) {
      setMsg({ text: e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error ?? '', bad: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="ring-vote" aria-label={r.title}>
      <h3>{r.title}</h3>
      <p>{r.when(building)}</p>
      <div className="ring-vote-grid" data-open={!!me}>
        {RING_THEMES.map((id) => (
          <button key={id} type="button" className="ring-choice" data-theme-id={id} aria-pressed={mine === id} disabled={!me} aria-busy={busy} onClick={() => void choose(id)}>
            <span className="ring-choice-art">
              <RingArt theme={id} />
              {mine === id && <span className="ring-choice-mine">✓<span> {r.mine}</span></span>}
            </span>
            <b>{r.names[id]}</b>
            <small>{r.looks[id]}</small>
            <span className="ring-choice-votes">
              <i><i style={{ width: `${total ? (votes[id] / total) * 100 : 0}%` }} /></i>
              <span>{r.votes(votes[id])}{ahead.length === 1 && ahead[0] === id ? ` · ${r.ahead}` : ''}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="ring-vote-note" role="status" data-bad={!!msg?.bad}>{msg?.text ?? (me ? (mine ? r.change : r.choose) : r.residents)}</p>
    </section>
  );
}
