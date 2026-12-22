import { WalkSign } from './WalkSign';
import { useState } from 'react';
import { ITEMS, ITEM_BY_ID, RULES, isReleased, isWishable } from '@towncoded/shared';
import { ApiError } from '../api';
import { fmt, useLang } from '../i18n';

/** Shop items a spirit can wish for: decorations, pets and clothes sold in the shop (not homes, capsules or forge). */
const WISHABLE = ITEMS.filter(isWishable);

/**
 * The wishlist: items the spirit buys by itself, in order, when its Ki stay above the reserve.
 * Checked a few times an hour; a notice says what was bought.
 */
export function WishlistPanel({ w, act }: { w: { wishlist: string[]; reserve: number }; act: (body: Record<string, unknown>) => Promise<unknown> }) {
  const { t, lang } = useLang();
  const x = t.wishlist;
  const [reserve, setReserve] = useState(String(w.reserve));
  const [msg, setMsg] = useState<string | null>(null);
  const save = async (items: string[], r = Number(reserve) || 0) => {
    setMsg(null);
    try {
      await act({ action: 'wishlist', items, reserve: r });
      setMsg(x.saved);
    } catch (e) {
      setMsg(e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error);
    }
  };
  const name = (id: string) => ITEM_BY_ID.get(id)?.name[lang] ?? id;
  const move = (i: number, d: number) => {
    const list = [...w.wishlist];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    void save(list);
  };
  const options = WISHABLE.filter((i) => isReleased(i.expansion, Date.now()) && !w.wishlist.includes(i.id));
  return (
    <div className="panel stack" style={{ padding: 12, gap: 8 }}>
      <b>⭐ {x.title}</b>
      <p className="faint" style={{ margin: 0, fontSize: 13 }}>{x.about}</p>
      {w.wishlist.length === 0 ? (
        <p className="faint" style={{ margin: 0 }}>{x.empty}</p>
      ) : (
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          {w.wishlist.map((id, i) => (
            <li key={id}>
              <span className="row" style={{ gap: 4, justifyContent: 'space-between' }}>
                <span>
                  {name(id)} · <span className="ki">{fmt(ITEM_BY_ID.get(id)?.price ?? 0, lang)}</span>
                </span>
                <span className="row" style={{ gap: 2 }}>
                  <button className="btn small" onClick={() => move(i, -1)} disabled={i === 0} aria-label={x.up}>
                    ↑
                  </button>
                  <button className="btn small ghost" onClick={() => void save(w.wishlist.filter((x2) => x2 !== id))} aria-label={x.remove}>
                    <WalkSign of="close" />
                  </button>
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
      {w.wishlist.length < RULES.wishlistMax && (
        <select
          className="input"
          style={{ fontSize: 13 }}
          value=""
          aria-label={x.add}
          onChange={(e) => e.target.value && void save([...w.wishlist, e.target.value])}
        >
          <option value="">＋ {x.add}</option>
          {options.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name[lang]} · {i.price} Ki
            </option>
          ))}
        </select>
      )}
      <label className="row" style={{ gap: 6, alignItems: 'center', fontSize: 13 }}>
        {x.reserve}
        <input className="input" style={{ width: 100 }} inputMode="numeric" value={reserve} onChange={(e) => setReserve(e.target.value.replace(/\D/g, ''))} />
        <button className="btn small" onClick={() => void save(w.wishlist)}>
          {x.save}
        </button>
      </label>
      {msg && <p className="faint" style={{ margin: 0 }} role="status">{msg}</p>}
    </div>
  );
}
