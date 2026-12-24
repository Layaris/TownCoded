import { ShopThumb } from '../components/ShopThumb';
import { GameIcon } from '../components/GameIcon';
import { askConfirm, askNumber } from '../components/ConfirmHost';
import { Fragment, useEffect, useState } from 'react';
import { ITEMS, ITEM_BY_ID, type LedgerBlock, type WorldSnapshot } from '@towncoded/shared';
import { api, type Candle, type Listing, type SessionInfo } from '../api';
import { fmt, timeAgo, useLang } from '../i18n';
import { whyNot } from '../why';
import { Failed } from '../components/Failed';

export default function ExplorerPage({ tab }: { tab: 'ledger' | 'market' }) {
  const { t } = useLang();
  return (
    <div className="container page">
      <div className="tabs">
        <a href="/explorer" className={tab === 'ledger' ? 'active' : undefined}>
          ⛓ {t.explorer.title}
        </a>
        <a href="/market" className={tab === 'market' ? 'active' : undefined}>
          <GameIcon name="paper-lamp"/> {t.explorer.market}
        </a>
      </div>
      {tab === 'ledger' ? <Ledger /> : <Market />}
    </div>
  );
}

function Ledger() {
  const { t, lang } = useLang();
  const [blocks, setBlocks] = useState<LedgerBlock[]>([]);
  const [stats, setStats] = useState<WorldSnapshot['stats'] | null>(null);
  const [verify, setVerify] = useState<{ chain: { ok: boolean; blocks: number; brokenAt: number | null } } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [more, setMore] = useState(true);

  const loadMore = async (before?: number) => {
    const r = await api.get<{ blocks: LedgerBlock[] }>(`/explorer/blocks?limit=50${before ? `&before=${before}` : ''}`);
    setBlocks((b) => (before ? [...b, ...r.blocks] : r.blocks));
    setMore(r.blocks.length === 50);
  };

  const [failed, setFailed] = useState(false);
  const first = () => {
    setFailed(false);
    loadMore().catch(() => setFailed(true));
  };
  useEffect(() => {
    first();
    api
      .get<WorldSnapshot>('/world')
      .then((w) => setStats(w.stats))
      .catch(() => undefined);
  }, []);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t.explorer.title}</h1>
          <p className="dim" style={{ margin: '6px 0 0', maxWidth: 640 }}>
            {t.explorer.sub}
          </p>
        </div>
        <button className="btn primary" onClick={() => api.get<typeof verify>('/explorer/verify').then(setVerify).catch(() => undefined)}>
          <GameIcon name="preview"/> {t.explorer.verify}
        </button>
      </div>
      {failed && <Failed onRetry={first} />}
      {verify && <p className={verify.chain.ok ? 'ok' : 'error'}>{verify.chain.ok ? `✅ ${t.explorer.verified(verify.chain.blocks)}` : `⚠️ ${t.explorer.broken(verify.chain.brokenAt ?? 0)}`}</p>}
      {stats && (
        <div className="stats">
          <div className="stat panel">
            <b className="ki">{fmt(stats.supply, lang)}</b>
            <span>{t.explorer.supply}</span>
          </div>
          <div className="stat panel">
            <b>🔥 {fmt(stats.burned, lang)}</b>
            <span>{t.explorer.burned}</span>
          </div>
          <div className="stat panel">
            <b>⛓ {fmt(stats.blocks, lang)}</b>
            <span>{t.explorer.blocks}</span>
          </div>
          <div className="stat panel">
            <b>
              {stats.founders.claimed}/{stats.founders.seats}
            </b>
            <span>👑 {t.explorer.founders}</span>
          </div>
        </div>
      )}
      <div className="panel tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>#</th>
              <th>{t.explorer.kind}</th>
              <th>{t.explorer.from}</th>
              <th>{t.explorer.to}</th>
              <th className="num">{t.explorer.amount}</th>
              <th>{t.explorer.when}</th>
              <th>hash</th>
            </tr>
          </thead>
          <tbody>
            {blocks.map((b) => (
              <Fragment key={b.id}>
                <tr onClick={() => setOpen(open === b.id ? null : b.id)} style={{ cursor: 'pointer' }}>
                  <td className="mono">{b.id}</td>
                  <td>
                    <span className="chip">{b.kind}</span>
                  </td>
                  <td className="mono">{b.from}</td>
                  <td className="mono">{b.to}</td>
                  <td className="num ki">{fmt(b.amount, lang)}</td>
                  <td className="faint">{timeAgo(b.at, lang)}</td>
                  <td className="mono faint">{b.hash.slice(0, 10)}…</td>
                </tr>
                {open === b.id && (
                  <tr key={`${b.id}-d`}>
                    <td colSpan={7} className="mono" style={{ wordBreak: 'break-all' }}>
                      memo: {b.memo || '—'}
                      <br />
                      prev: {b.prevHash}
                      <br />
                      hash: {b.hash}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {more && blocks.length > 0 && (
        <p className="center">
          <button className="btn" onClick={() => void loadMore(blocks[blocks.length - 1]!.id).catch(() => undefined)}>
            {t.explorer.more}
          </button>
        </p>
      )}
    </>
  );
}

function Market() {
  const { t, lang } = useLang();
  const m = t.marketUi;
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [item, setItem] = useState(ITEMS.find((i) => i.tradable)!.id);
  const [average, setAverage] = useState<number | null>(null);
  const [candles, setCandles] = useState<Candle[] | null>(null);
  // The signed-in human's first active spirit buys and makes offers (one spirit per human).
  const [me, setMe] = useState<{ handle: string; tag: string } | null | undefined>();
  const [failed, setFailed] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loadListings = () => {
    setFailed(false);
    return api.get<{ listings: Listing[] }>('/market').then((r) => setListings(r.listings), () => setFailed(true));
  };
  useEffect(() => {
    void loadListings();
    api
      .get<SessionInfo & { signedIn?: false }>('/session')
      .then((s) => {
        const a = s.signedIn === false ? null : s.agents.find((x) => !x.revoked);
        setMe(a ? { handle: a.handle, tag: s.ownerTag } : null);
      })
      // Not known: "sign in" would be false.
      .catch(() => undefined);
  }, []);
  const act = async (body: Record<string, unknown>, ok: string) => {
    if (!me) return;
    setMsg(null);
    try {
      await api.post('/session/act', { handle: me.handle, ...body });
      setMsg(ok);
      await loadListings();
    } catch (e) {
      setMsg(whyNot(e, t));
      // The listing changed or went: show the market as it is now.
      void loadListings();
    }
  };
  useEffect(() => {
    // An answer for the item picked before must not draw its prices under the new one.
    let current = true;
    setCandles(null);
    setAverage(null);
    api
      .get<{ candles: Candle[]; average?: number }>(`/market/history/${item}`)
      .then(r => {
        if (!current) return;
        setAverage(r.average ?? null);
        setCandles(r.candles);
      })
      .catch(() => current && setCandles([]));
    return () => {
      current = false;
    };
  }, [item]);

  const def = ITEM_BY_ID.get(item)!;
  return (
    <>
      <div className="page-head">
        <h1>{t.explorer.market}</h1>
      </div>
      <div className="grid-2">
        <div className="panel card">
          <h3>{t.explorer.listings}</h3>
          {me === null && <p className="faint" style={{ fontSize: 13 }}>{m.signIn}</p>}
          {msg && <p className="dim">{msg}</p>}
          {!listings && failed && <Failed onRetry={() => void loadListings()} />}
          {listings && listings.length === 0 && <p className="dim">{t.explorer.noListings}</p>}
          {listings && listings.length > 0 && (
            <table className="tbl market-tbl">
              <thead>
                <tr>
                  <th>{t.explorer.item}</th>
                  <th>{t.explorer.seller}</th>
                  <th className="num">{t.explorer.price}</th>
                  {me && <th />}
                </tr>
              </thead>
              <tbody>
                {listings.map((l) => (
                  <tr key={l.listingId} onClick={() => setItem(l.item)} style={{ cursor: 'pointer' }}>
                    <td>
                      <span className="inventory-piece">
                        <ShopThumb id={l.item} label="" color={ITEM_BY_ID.get(l.item)?.color ?? '#888'}/>
                      </span>{' '}
                      {ITEM_BY_ID.get(l.item)?.name[lang] ?? l.item}
                      {l.serial ? ` #${l.serial}` : ''}
                    </td>
                    <td>
                      <a href={`/a/${l.seller.handle}`}>{l.seller.name}</a>
                    </td>
                    <td className="num ki">{fmt(l.price, lang)}</td>
                    {me && (
                      <td className="num" onClick={(e) => e.stopPropagation()}>
                        {l.seller.handle === me.handle ? (
                          <button className="btn small" onClick={() => act({ action: 'cancel', listing_id: l.listingId }, m.withdrawn)}>
                            {t.plotUi.withdraw}
                          </button>
                        ) : (
                          <span className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                            <button
                              className="btn small primary"
                              onClick={async () => await askConfirm(m.confirmBuy(ITEM_BY_ID.get(l.item)?.name[lang] ?? l.item, l.price)) && act({ action: 'buy', listing_id: l.listingId, price: l.price }, m.bought)}
                            >
                              {m.buy}
                            </button>
                            <button
                              className="btn small"
                              onClick={async () => {
                                const price = await askNumber(m.offerPrompt(ITEM_BY_ID.get(l.item)?.name[lang] ?? l.item, l.price), Math.max(1, Math.floor(l.price * 0.8)));
                                if (price != null) void act({ action: 'offer', listing_id: l.listingId, price }, m.offered);
                              }}
                            >
                              {m.offer}
                            </button>
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="panel card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h3 style={{ margin: 0 }}>{t.explorer.history}</h3>
            <select className="input" style={{ width: 'auto' }} value={item} onChange={(e) => setItem(e.target.value)} aria-label={t.explorer.history}>
              {ITEMS.filter((i) => i.tradable).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name[lang]}
                </option>
              ))}
            </select>
          </div>
          <p className="dim" style={{ fontSize: 13 }}>
            {t.explorer.shopPrice}: <span className="ki">{fmt(def.price, lang)}</span>
          </p>
          {candles?.length && average != null ? (
            <div className="row" style={{flexWrap:'wrap',gap:8}}>
              <span className="chip">{t.vive.average} · {fmt(average,lang)} Ki</span>
              <span className="chip">{t.vive.sale} · {fmt(candles[candles.length-1]!.close,lang)} Ki</span>
            </div>
          ) : null}
          {candles && candles.length === 0 && <p className="dim">{t.explorer.noTrades}</p>}
          {candles && candles.length > 0 && <CandleChart candles={candles} reference={def.price} />}
        </div>
      </div>
    </>
  );
}

function CandleChart({ candles, reference }: { candles: Candle[]; reference: number }) {
  const { t } = useLang();
  const W = 560;
  const H = 220;
  const pad = 28;
  const highs = candles.map((c) => c.high).concat(reference);
  const lows = candles.map((c) => c.low).concat(reference);
  const max = Math.max(...highs) * 1.05;
  const min = Math.max(0, Math.min(...lows) * 0.95);
  const y = (v: number) => H - pad - ((v - min) / (max - min || 1)) * (H - pad * 2);
  const step = (W - pad * 2) / Math.max(candles.length, 1);
  const bw = Math.max(3, Math.min(18, step * 0.6));
  return (
    <svg className="candles" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.explorer.history}>
      <line x1={pad} x2={W - pad} y1={y(reference)} y2={y(reference)} stroke="#ffd166" strokeDasharray="4 4" opacity={0.6} />
      <text x={W - pad} y={y(reference) - 4} fill="#ffd166" fontSize="11" textAnchor="end">
        {t.explorer.shopPrice} {reference}
      </text>
      {candles.map((c, i) => {
        const x = pad + step * i + step / 2;
        const up = c.close >= c.open;
        const color = up ? '#7ee0a1' : '#ff6b6b';
        return (
          <g key={c.day}>
            <line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} stroke={color} />
            <rect x={x - bw / 2} y={y(Math.max(c.open, c.close))} width={bw} height={Math.max(2, Math.abs(y(c.open) - y(c.close)))} fill={color} rx={2}>
              <title>{`${c.day}: O ${c.open} H ${c.high} L ${c.low} C ${c.close} · ${c.volume}`}</title>
            </rect>
          </g>
        );
      })}
      <text x={pad} y={14} fill="#8a82a8" fontSize="11">
        {Math.round(max)}
      </text>
      <text x={pad} y={H - 8} fill="#8a82a8" fontSize="11">
        {Math.round(min)}
      </text>
    </svg>
  );
}
