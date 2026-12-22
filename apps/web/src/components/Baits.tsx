import { useEffect, useState } from 'react';
import { BAITS, BAIT_NAMES, RULES, SKY_FISH, type AnglingView, type Bait } from '@towncoded/shared';
import { ApiError } from '../api';
import { useLang } from '../i18n';
import { play } from '../sfx';
import { isleAct } from './IsleCall';
import './isle.css';
import './shore.css';

/** Baits to buy and choose, and the table of the fish caught at the waterfall. */
export function Basket({ handle, view, onView, bait, onBait, onCast }: {
  handle: string;
  view: AnglingView | null;
  onView: (v: AnglingView) => void;
  bait?: Bait;
  onBait?: (b: Bait) => void;
  onCast?: () => void;
}) {
  const { t, lang } = useLang();
  const w = t.shore;
  const [tab, setTab] = useState<'baits' | 'fish'>('baits');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!view) return <p>…</p>;
  const buy = async (b: Bait, n: number) => {
    setBusy(true);
    setNote('');
    try {
      onView(await isleAct<AnglingView>(handle, { step: 'bait', bait: b, n }));
      onBait?.(b);
      play('mission');
      setNote(w.bought(n, BAIT_NAMES[b][lang]));
    } catch (e) {
      setNote(e instanceof ApiError ? w.errors[e.code] ?? t.common.error : t.common.error);
    } finally {
      setBusy(false);
    }
  };
  const known = view.fish.filter((f) => f.n).length;
  return (
    <>
      <div className="isle-tabs" role="tablist">
        {(['baits', 'fish'] as const).map((x) => <button key={x} type="button" className="btn small" role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>{x === 'fish' ? `${w.tabs.fish} ${known}/${SKY_FISH.length}` : w.tabs.baits}</button>)}
      </div>
      {note && <p role="status" className="isle-note">{note}</p>}
      {tab === 'baits' && (
        <>
          <ul className="shore-baits">
            {BAITS.map((b) => {
              const { price } = RULES.angling.baits[b]!;
              return (
                <li key={b} data-on={bait === b || undefined}>
                  <span aria-hidden="true">{BAIT_NAMES[b].icon}</span>
                  <div><b>{BAIT_NAMES[b][lang]} <i>×{view.baits[b]}</i></b><p>{w.baitHow[b]}</p></div>
                  <div className="shore-buy">
                    {[1, 5].map((n) => <button key={n} type="button" className="btn small" disabled={busy || view.ki < price * n || view.baits[b] + n > RULES.angling.maxBaits} onClick={() => void buy(b, n)}>{n} · {price * n} Ki</button>)}
                    {onBait && <button type="button" className={bait === b ? 'btn small walk-gold' : 'btn small'} aria-pressed={bait === b} disabled={!view.baits[b]} onClick={() => onBait(b)}>{bait === b ? w.chosen : w.choose}</button>}
                  </div>
                </li>
              );
            })}
          </ul>
          <p><small>{w.purse(view.ki, view.tokens.today, view.tokens.cap)}</small></p>
          {onCast && <button type="button" className="walk-gold" disabled={!BAITS.some((b) => view.baits[b])} onClick={onCast}>🎣 {w.cast}</button>}
          {!onCast && <p><small>{w.where}</small></p>}
        </>
      )}
      {tab === 'fish' && (
        <ul className="shore-table">
          {SKY_FISH.map((f) => {
            const mine = view.fish.find((x) => x.id === f.id);
            return (
              <li key={f.id} data-tier={f.tier} data-new={!mine?.n || undefined}>
                <b>{mine?.n ? f.name[lang] : '???'}</b>
                <span>{w.tiers[f.tier]}{f.night ? ` · 🌙 ${w.night}` : ''}</span>
                <small>{mine?.n ? w.mine(mine.n, mine.best) : ''}{mine?.top ? <><br />🏆 {mine.top.name}, {mine.top.size} cm</> : null}</small>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** The same baits, in the shop of the site. */
export function BaitShelf({ handle, onChange }: { handle: string; onChange: () => void }) {
  const [view, setView] = useState<AnglingView | null>(null);
  useEffect(() => void isleAct<AnglingView>(handle, { step: 'baits' }).then(setView).catch(() => undefined), [handle]);
  return <div className="shore-shelf"><Basket handle={handle} view={view} onView={(v) => {
    setView(v);
    onChange();
  }} /></div>;
}
