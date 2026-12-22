import { GameIcon } from './GameIcon';
import { useState } from 'react';
import { MATERIALS, RULES, TRADES, WORKSHOP_NAMES } from '@towncoded/shared';
import { ApiError, type WorkshopState } from '../api';
import { askConfirm } from './ConfirmHost';
import { useLang } from '../i18n';

/**
 * The workshop that produces: the human picks it, it makes its material while the AI works, and the
 * materials go to the island's weekly order (they can never be given or sold).
 */
export function WorkshopPanel({ w, act, reload }: { reload: () => Promise<unknown>; w: WorkshopState; act: (body: Record<string, unknown>) => Promise<unknown> }) {
  const { t, lang } = useLang();
  const b = t.bottega;
  const [picking, setPicking] = useState(!w.chosen);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (body: Record<string, unknown>, ok?: string | ((r: Record<string, unknown>) => string)) => {
    setMsg(null);
    try {
      const r = ((await act(body)) ?? {}) as Record<string, unknown>;
      if (ok) setMsg(typeof ok === 'function' ? ok(r) : ok);
    } catch (e) {
      setMsg(e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error);
    }
  };
  const mat = (trade: string) => `${MATERIALS[trade]?.icon ?? '📦'} ${MATERIALS[trade]?.[lang] ?? trade}`;
  const when = (at: number) => new Date(at).toLocaleString(lang, { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  const helpOpen = w.order != null && Date.now() >= w.order.helpFrom;
  const owned = Object.entries(w.materials).filter(([, n]) => n > 0);
  const choose = async (trade: string) => {
    if (w.switchKi > 0 && !(await askConfirm(b.confirmSwitch(WORKSHOP_NAMES[trade]?.[lang] ?? trade, w.switchKi)))) return;
    await run({ action: 'workshop', trade });
    setPicking(false);
  };
  return (
    <div className="panel stack" style={{ padding: 12, gap: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>
          <GameIcon name="forge"/> {WORKSHOP_NAMES[w.trade]?.[lang] ?? w.trade}
        </b>
        <button className="btn small" onClick={() => setPicking(!picking)} aria-expanded={picking}>
          {b.change}
        </button>
      </div>
      <p className="faint" style={{ margin: 0, fontSize: 13 }}>{b.makes(mat(w.trade), w.perPieceKi)}</p>
      <div className="level-next">
        <span className="bar small">
          <span style={{ width: `${Math.min(100, (w.progressKi / w.perPieceKi) * 100)}%` }} />
        </span>
        <span className="faint">{b.progress(w.progressKi, w.perPieceKi)}</span>
      </div>
      {picking && (
        <div className="stack" style={{ gap: 4 }}>
          <span className="faint" style={{ fontSize: 13 }}>{w.switchKi > 0 ? b.chooseCost(w.switchKi) : b.chooseFree}</span>
          <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
            {Object.keys(TRADES).map((trade) => (
              <button key={trade} className={`btn small${trade === w.trade ? ' primary' : ''}`} aria-pressed={trade === w.trade} onClick={() => void choose(trade)}>
                {WORKSHOP_NAMES[trade]?.[lang]} · {MATERIALS[trade]?.icon}
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <b style={{ fontSize: 14 }}>{b.stock}</b>
        <p style={{ margin: '2px 0 0' }}>{owned.length ? owned.map(([k, n]) => `${mat(k)} × ${n}`).join(' · ') : <span className="faint">{b.none}</span>}</p>
      </div>
      <div>
        <b style={{ fontSize: 14 }}>{b.order}</b>
        {!w.order || Object.keys(w.order.need).length === 0 ? (
          <p className="faint" style={{ margin: 0 }}>{b.orderNone}</p>
        ) : (
          <div className="stack" style={{ gap: 4, marginTop: 4 }}>
            {Object.entries(w.order.need).map(([trade, need]) => {
              const got = w.order!.got[trade] ?? 0;
              const have = w.materials[trade] ?? 0;
              const n = Math.min(have, need - got);
              // Last days of the week: the material left over most (after what the order still wants of it) covers the rest.
              const spare = Object.entries(w.materials)
                .filter(([k]) => k !== trade)
                .map(([k, m]) => ({ k, m: m - Math.max(0, (w.order!.need[k] ?? 0) - (w.order!.got[k] ?? 0)) }))
                .sort((x, y) => y.m - x.m)[0];
              const missing = need - got;
              // No button: say who makes it, or how far the next piece is.
              const why = w.order!.done || n > 0 ? '' : missing <= 0 ? b.rowDone : trade === w.trade ? b.rowMine(Math.max(1, Math.ceil(w.perPieceKi - w.progressKi))) : b.rowOther(WORKSHOP_NAMES[trade]?.[lang] ?? trade);
              const cover = helpOpen && n <= 0 && spare ? Math.min(need - got, Math.floor(spare.m / RULES.orderHelpPieces)) : 0;
              return (
                <div key={trade} className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
                  <span>
                    {mat(trade)}: {got}/{need}
                  </span>
                  {why && cover <= 0 && <span className="faint" style={{ fontSize: 13, textAlign: 'right' }}>{why}</span>}
                  {!w.order!.done && n > 0 && (
                    <button className="btn small primary" onClick={() =>
                        // What the server accepted and paid (a neighbour may have delivered meanwhile), and the bonus if it completed the order.
                        void run({ action: 'deliver', trade, pieces: n }, (r) =>
                          [b.thanks(Number(r.delivered ?? 0), Number(r.ki ?? 0)), r.done ? b.orderDone(w.order!.doneKi) : ''].filter(Boolean).join(' · '),
                        )
                      }>
                      {b.deliver(n)}
                    </button>
                  )}
                  {!w.order!.done && cover > 0 && (
                    <button className="btn small" onClick={() =>
                        void run({ action: 'deliver', trade, pieces: cover, with: spare!.k }, (r) =>
                          [b.thanks(Number(r.delivered ?? 0), Number(r.ki ?? 0)), r.done ? b.orderDone(w.order!.doneKi) : ''].filter(Boolean).join(' · '),
                        )
                      }>
                      {b.cover(cover, `${MATERIALS[spare!.k]?.icon ?? '📦'} × ${cover * RULES.orderHelpPieces}`)}
                    </button>
                  )}
                </div>
              );
            })}
            {w.order.done ? <p style={{ margin: 0 }}>{b.orderDone(w.order.doneKi)}</p> : null}
            {!w.order.done && !(w.trade in w.order.need) && !helpOpen && <p style={{ margin: 0, fontSize: 13 }}>{b.notAsked(mat(w.trade), when(w.order.helpFrom))}</p>}
            {!w.order.done && <p className="faint" style={{ margin: 0, fontSize: 13 }}>{helpOpen ? b.helpNow : b.helpLater(when(w.order.helpFrom))}</p>}
            {w.order.mine > 0 && <p className="faint" style={{ margin: 0, fontSize: 13 }}>{b.mine(w.order.mine)}</p>}
            <p className="faint" style={{ margin: 0, fontSize: 12 }}>{b.reward(w.order.pieceKi, w.order.doneKi)}</p>
          </div>
        )}
      </div>
      <section className="stack" style={{gap:6}}>
        <b>{t.life.project}</b><small>{t.life.plan}</small>
        {w.commission?.finished ? <>
          <small>{t.life.finished}</small>
          <button className="btn small" disabled={(w.materials[w.trade] ?? 0) < RULES.commissionPieces}
            onClick={() => void run({action:'commission',step:'craft',copies:w.commission!.copies})}>{t.life.craft} · {mat(w.trade)} × {RULES.commissionPieces}</button>
          {w.commission.copies > 0 && <>
            <small className="faint">{t.life.copies(w.commission.copies)}</small>
            <button className="btn small danger" onClick={() => void run({ action:'commission', step:'dismantle' })}>{t.life.dismantle}</button>
          </>}
        </> : w.commission ? <>
          <small>{t.life.waiting} {mat(w.commission.trade)}</small>
          <small className="faint">{t.life.solo(when(w.commission.soloAt))}</small>
          <button className="btn small ghost" onClick={() => void run({ action:'commission', step:'cancel' })}>{t.life.cancel}</button>
        </> : <>
          <button className="btn small" disabled={!w.order || (w.materials[w.trade] ?? 0) < RULES.commissionPieces} onClick={() => void run({ action:'commission', step:'open' })}>{t.life.open} · {mat(w.trade)}</button>
          {w.offers?.filter(o => o.trade !== w.trade).map(o => <button className="btn small" key={o.handle} disabled={(w.materials[w.trade] ?? 0) < RULES.commissionPieces}
            onClick={() => void run({ action:'commission', step:'join', partner:o.handle })}>{t.life.join} {o.name} · {mat(o.trade)}</button>)}
          {(w.materials[w.trade] ?? 0) < RULES.commissionPieces && <small className="faint">{t.life.needPiece(mat(w.trade), w.materials[w.trade] ?? 0)}</small>}
        </>}
        {!w.commission?.finished && <button className="btn small" onClick={() => void reload()}>{t.life.reload}</button>}
      </section>
      {msg && <p className="faint" style={{ margin: 0 }} role="status">{msg}</p>}
    </div>
  );
}
