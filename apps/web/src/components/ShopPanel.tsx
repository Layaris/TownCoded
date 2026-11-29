import { ShopPreview } from './ShopPreview';
import type { AgentView } from '@towncoded/shared';
import { askConfirm } from './ConfirmHost';
import { useEffect, useState } from 'react';
import { ITEM_BY_ID, RANKS, RULES, homeName } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { fmt, useLang } from '../i18n';

interface ShopItem {
  id: string;
  slot: string;
  price: number;
  minLevel: number;
  remaining: number | null;
  available: boolean;
  blocked: string | null;
  owned: boolean;
}

type Wearing = { outfit: string | null; head: string | null; accessory: string | null };
const WEARABLE = ['outfit', 'head', 'accessory'];
const SHOP_THUMBS = '/assets/anteprime-negozio-v1';

/** Static picture of the item (made by scripts/shop-thumbs.mjs); the colour chip stays as a fallback. */
function ShopThumb({ id, color, label, onOpen }: { id: string; color: string; label: string; onOpen?: () => void }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="swatch" style={{ background: color }} aria-hidden="true" />;
  const img = <img src={`${SHOP_THUMBS}/${id}.png`} alt={label} loading="lazy" decoding="async" width={256} height={256} onError={() => setFailed(true)} />;
  return onOpen ? (
    <button type="button" className="shop-thumb" onClick={onOpen} aria-label={label}>
      {img}
    </button>
  ) : (
    <span className="shop-thumb">{img}</span>
  );
}

/** The human spends their spirit's Ki from the dashboard: clothes first, then home items. */
export function ShopPanel({ agent, wearing, onChange }: { agent: AgentView; wearing: Wearing; onChange: () => void }) {
  const { t, lang } = useLang();
  const handle = agent.handle;
  const [preview,setPreview] = useState<string | null>(null);
  const s = t.shopUi;
  const [data, setData] = useState<{ balance: number; items: ShopItem[]; build?: { item: string; tier: number; done: number; need: number } | null } | null>(null);
  const [tab, setTab] = useState<'look' | 'home'>('look');
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => api.get<NonNullable<typeof data>>(`/session/shop/${handle}`).then(setData).catch(() => setData(null));
  useEffect(() => {
    void load();
  }, [handle]);

  const act = async (path: string, body: Record<string, unknown>, ok: string) => {
    setMsg(null);
    try {
      await api.post(path, { handle, ...body });
      setMsg(ok);
      await load();
      onChange();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : t.common.error);
    }
  };

  const why = (it: ShopItem) => {
    const b = it.blocked ?? '';
    if (b.startsWith('rank_')) return s.needRank(RANKS[it.minLevel]?.title ?? '');
    return s.blocked[b] ?? b;
  };

  if (!data) return <p className="faint">{t.common.loading}</p>;
  const items = data.items.filter((i) => (tab === 'look' ? WEARABLE.includes(i.slot) : !WEARABLE.includes(i.slot)));
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="row" style={{ gap: 6 }}>
          <button className={`btn small${tab === 'look' ? ' primary' : ''}`} onClick={() => setTab('look')} aria-pressed={tab === 'look'}>
            👘 {s.look}
          </button>
          <button className={`btn small${tab === 'home' ? ' primary' : ''}`} onClick={() => setTab('home')} aria-pressed={tab === 'home'}>
            🏡 {s.home}
          </button>
        </span>
        <span className="ki">{fmt(data.balance, lang)}</span>
      </div>
      <p className="faint" style={{ margin: 0, fontSize: 12 }}>{s.note}</p>
      {tab === 'home' && <p className="faint" style={{ margin: 0, fontSize: 12 }}>{s.buildNote}</p>}
      {tab === 'home' && data.build && (
        <div className="manage">
          <b>{s.building(homeName(data.build.tier)[lang], data.build.done, data.build.need)}</b>
          <div className="bar" style={{ marginTop: 6 }}>
            <span style={{ width: `${Math.min(100, (data.build.done / Math.max(1, data.build.need)) * 100)}%` }} />
          </div>
        </div>
      )}
      {msg && <p className="dim" style={{ margin: 0 }}>{msg}</p>}
      {preview && <ShopPreview key={preview} agent={agent} item={preview} close={() => setPreview(null)} />}
      <div className="shop-grid">
        {items.map((it) => {
          const def = ITEM_BY_ID.get(it.id);
          const slot = it.slot as keyof Wearing;
          const worn = WEARABLE.includes(it.slot) && wearing[slot] === it.id;
          return (
            <div key={it.id} className="shop-item panel">
              <ShopThumb id={it.id} color={def?.color ?? '#888'} label={def?.name[lang] ?? it.id} onOpen={it.slot !== 'home' ? () => setPreview(it.id) : undefined} />
              <b>{def?.name[lang] ?? it.id}</b>
              <span className="faint" style={{ fontSize: 12 }}>
                {s.slots[it.slot] ?? it.slot}
                {it.remaining != null && ` · ${s.left(it.remaining)}`}
              </span>
              {it.slot !== 'home' && <button className="btn small" onClick={() => setPreview(it.id)}>{t.life.preview}</button>}
              {it.owned && WEARABLE.includes(it.slot) ? (
                <button className="btn small" onClick={() => act('/session/wear', { slot: it.slot, item: worn ? null : it.id }, worn ? s.removed : s.worn)}>
                  {worn ? s.takeOff : s.wear}
                </button>
              ) : it.available ? (
                <button
                  className="btn small primary"
                  onClick={async () => {
                    const label = def?.name[lang] ?? it.id;
                    const need = it.slot === 'home' ? (it.id === 'pagoda_floor' ? RULES.pagodaFloorBuildTasks : RULES.homeBuildTasks[def?.tier ?? 1] ?? 10) : 0;
                    if (await askConfirm(need ? s.buildConfirm(label, it.price, need) : s.confirm(label, it.price))) void act('/session/purchase', { item: it.id }, s.bought);
                  }}
                >
                  {s.buy} · <span className="ki">{fmt(it.price, lang)}</span>
                </button>
              ) : (
                <span className="faint" style={{ fontSize: 12 }}>
                  {fmt(it.price, lang)} Ki · {why(it)}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
