import { RankNeed } from './RankNeed';
import { RewardReveal } from './RewardReveal';
import { GameIcon, type GameIconName } from './GameIcon';
import { BaitShelf } from './Baits';
import { ShopPreview } from './ShopPreview';
import type { AgentView } from '@towncoded/shared';
import { askConfirm } from './ConfirmHost';
import { Hint } from './Hint';
import { useEffect, useState } from 'react';
import { HOME_FLOORS, HOME_PART_BY_ID, HOME_ROOMS, ITEM_BY_ID, RANKS, RULES, homeName, type Perk } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { fmt, useLang } from '../i18n';
import { shopThumbPath } from '../shopThumbs';

interface ShopItem {
  id: string;
  slot: string;
  price: number;
  minLevel: number;
  egg?: boolean;
  remaining: number | null;
  supply?: number | null;
  drop?: string | null;
  available: boolean;
  blocked: string | null;
  owned: boolean;
}

type Wearing = { outfit: string | null; head: string | null; accessory: string | null; aura?: string | null; trail?: string | null; shoes?: string | null; charm?: string | null; gadget?: string | null; mount?: string | null };
const WEARABLE = ['outfit', 'head', 'accessory', 'aura', 'trail', 'shoes', 'charm', 'gadget', 'mount'];
const CLOTHES = ['outfit', 'head', 'accessory'];
const GLOW = ['aura', 'trail'];
const STROLL = ['shoes', 'charm', 'gadget', 'mount'];
type Tab = 'look' | 'glow' | 'stroll' | 'home' | 'limited' | 'rooms' | 'baits';
interface PartRow {
  id: string;
  price: number;
  floor: number;
  minHome: number;
  owned: boolean;
  available: boolean;
  blocked: string | null;
  slots?: number;
  tasks?: number;
  building?: { done: number; need: number } | null;
}
/** Last day of a "YYYY-MM" month, in the reader's language. */
const monthEnd = (ym: string, lang: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y!, m!, 0, 12)).toLocaleDateString(lang, { day: 'numeric', month: 'long' });
};

import { play } from '../sfx';
import { ShopThumb } from './ShopThumb';

/** The human spends their spirit's Ki from the dashboard: clothes first, then home items. */
export function ShopPanel({ agent, wearing, onChange }: { agent: AgentView; wearing: Wearing; onChange: () => void }) {
  const { t, lang } = useLang();
  const handle = agent.handle;
  const [preview,setPreview] = useState<string | null>(null);
  const s = t.shopUi;
  const sp = t.spend;
  const [data, setData] = useState<{
    balance: number;
    items: ShopItem[];
    build?: { item: string; tier: number; done: number; need: number } | null;
    deals?: { items: string[]; discount: number };
    drop?: string;
    homeParts?: { home: number; floors: PartRow[]; rooms: PartRow[]; site?: { part: string; done: number; need: number } | null; perks?: Required<Perk> };
  } | null>(null);
  const [tab, setTab] = useState<Tab>('look');
  const [reward, setReward] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setFailed(false);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        setData(await api.get<NonNullable<typeof data>>(`/session/shop/${handle}`));
        return;
      } catch {
        if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 750));
      }
    }
    setFailed(true);
  };
  useEffect(() => {
    void load();
  }, [handle]);
  // The "Bought!" picture covers the item only for a moment.
  useEffect(() => {
    if (!reward) return;
    const timer = setTimeout(() => { setReward(''); setMsg(null); }, 5000);
    return () => clearTimeout(timer);
  }, [reward]);

  const act = async (path: string, body: Record<string, unknown>, ok: string) => {
    setMsg(null);
    setReward('');
    try {
      await api.post(path, { handle, ...body });
      if (path === '/session/purchase' && typeof body.item === 'string') setReward(body.item);
      if (path !== '/session/wear') play('mission');
      setMsg(ok);
      await load();
      onChange();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : t.common.error);
    }
  };

  const why = (it: ShopItem) => {
    const b = it.blocked ?? '';
    if (b.startsWith('rank_')) return <RankNeed level={it.minLevel} agent={agent}>{s.needRank(RANKS[it.minLevel]?.title ?? '')}</RankNeed>;
    return s.blocked[b] ?? sp.blocked[b] ?? b;
  };
  const partWhy = (p: PartRow) =>
    p.blocked === 'bigger_home_first' ? sp.needHome(homeName(p.minHome)[lang]) : (s.blocked[p.blocked ?? ''] ?? sp.blocked[p.blocked ?? ''] ?? p.blocked ?? '');

  if (failed) return <div role="alert">{t.common.error} <button className="btn small" onClick={load}>{t.vive.retry}</button></div>;
  if (!data) return <p className="faint">{t.common.loading}</p>;
  const items = data.items.filter((i) =>
    tab === 'look' ? CLOTHES.includes(i.slot) : tab === 'glow' ? GLOW.includes(i.slot) : tab === 'stroll' ? STROLL.includes(i.slot) : tab === 'limited' ? !!i.drop : tab === 'home' ? !WEARABLE.includes(i.slot) && !i.drop : false,
  );
  const tabs: [Tab, string, GameIconName?][] = [
    ['look', s.look, 'kimono'],
    ['glow', sp.tabGlow, 'glow'],
    ['stroll', sp.tabStroll, 'map'],
    ['home', s.home, 'home'],
    ['limited', sp.tabLimited, 'limited'],
    ['rooms', sp.tabRooms, 'rooms'],
    ['baits', t.shore.tabs.baits, 'boost-fish'],
  ];
  const buildStatus = (id: string, { done, need }: { done: number; need: number }) => {
    const label = sp.site(HOME_PART_BY_ID.get(id)?.name[lang] ?? id, done, need);
    return (
      <div className="shop-build">
        <span><GameIcon name="construction" /> {label}</span>
        <progress value={Math.min(done, need)} max={Math.max(need, 1)} aria-label={label} />
      </div>
    );
  };
  const limited = data.items.filter((i) => i.drop);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="shop-toolbar">
        <div className="shop-tabs" role="group" aria-label={s.open}>
          {tabs.map(([k, label, icon]) => (
            <button key={k} className={`btn small${tab === k ? ' primary' : ''}`} onClick={() => { setTab(k); setMsg(null); }} aria-pressed={tab === k}>
              {icon && <GameIcon name={icon} />} {label}
            </button>
          ))}
        </div>
        <span className="ki shop-balance">{fmt(data.balance, lang)}</span>
      </div>
      <p className="faint" style={{ margin: 0, fontSize: 12 }}>{s.note}</p>
      {tab === 'home' && <p className="faint" style={{ margin: 0, fontSize: 12 }}>{s.buildNote}</p>}
      {tab === 'glow' && <p className="faint" style={{ margin: 0, fontSize: 12 }}>{sp.glowNote}</p>}
      {tab === 'stroll' && <p className="faint" style={{ margin: 0, fontSize: 12 }}>{sp.strollNote}</p>}
      {tab === 'limited' && (
        <p className="faint" style={{ margin: 0, fontSize: 12 }}>
          {sp.limitedNote(limited.map((i) => i.supply).filter(Boolean).join(' / '))} {data.drop && sp.limitedEnds(monthEnd(data.drop, lang))} {sp.perkNote}
        </p>
      )}
      {tab === 'baits' && <BaitShelf handle={handle} onChange={() => {
        void load();
        onChange();
      }} />}
      {tab === 'rooms' && data.homeParts && (
        <div className="stack" style={{ gap: 10 }}>
          <p className="faint" style={{ margin: 0, fontSize: 12 }}>{sp.roomsNote}</p>
          {data.homeParts.site && buildStatus(data.homeParts.site.part, data.homeParts.site)}
          {data.homeParts.perks && <p style={{ margin: 0, fontSize: 12 }}><GameIcon name="glow"/> {sp.myPerks(sp.perkLines(data.homeParts.perks))}</p>}
          <div className="shop-section-house" role="img" aria-label={sp.houseSection(
            data.homeParts.rooms.filter((r) => r.owned).length, data.homeParts.rooms.length,
          )}>
            {[2, 1, 0].map((floor) => {
              const level = data.homeParts!.floors.find((part) => part.floor === floor);
              const parts = data.homeParts!.rooms.filter((part) => part.floor === floor);
              return (
                <div className={`shop-section-level${!level || level.owned ? ' owned' : ''}`} key={floor}>
                  <span>{sp.floorLabel(floor)}</span>
                  <div className="shop-section-cells">
                    {parts.map((part) => (
                      <span key={part.id} className={part.owned ? 'owned' : part.building ? 'building' : ''}>
                        <img src={shopThumbPath(part.id)} alt="" loading="lazy" width={42} height={42} />
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          {[0, 1, 2].map((floor) => {
            const f = data.homeParts!.floors.find((x) => x.floor === floor);
            const rooms = data.homeParts!.rooms.filter((r) => r.floor === floor);
            const buy = (p: PartRow, name: string) => async () => {
              const tasks = p.tasks ?? RULES.homePartTasks[p.id] ?? 10;
              if (await askConfirm(sp.buildConfirmTasks(name, p.price, tasks))) void act('/session/act', { action: 'home', part: p.id }, sp.partBuilt(name));
            };
            return (
              <div key={floor} className={`panel stack shop-floor${!f || f.owned ? " owned" : ""}`}>
                <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                  <span className="row shop-floor-title">
                    {f ? <img src={shopThumbPath(f.id)} width={44} height={44} alt="" loading="lazy" /> : <GameIcon name="rooms" />}
                    <b>{sp.floorLabel(floor)}</b>
                  </span>
                  {f &&
                    (f.owned ? (
                      <span className="faint">{sp.built}</span>
                    ) : f.building ? (
                      buildStatus(f.id, f.building)
                    ) : f.available ? (
                      <button className="btn small primary" onClick={buy(f, HOME_FLOORS.find((x) => x.id === f.id)!.name[lang])}>
                        <span>{sp.build}</span> <span className="ki">{fmt(f.price, lang)}</span>
                      </button>
                    ) : (
                      <span className="faint" style={{ fontSize: 12 }}>
                        {fmt(f.price, lang)} Ki · {partWhy(f)}
                      </span>
                    ))}
                </div>
                <div className="shop-grid">
                  {rooms.map((r) => {
                    const def = HOME_ROOMS.find((x) => x.id === r.id)!;
                    return (
                      <div key={r.id} className={`shop-item panel shop-room${r.owned ? " owned" : ""}`}>
                        <ShopThumb id={r.id} color="#78a08d" label={def.name[lang]} />
                        <b>{def.name[lang]}</b>
                        <span className="faint" style={{ fontSize: 12 }}>{sp.roomSlots(def.slots)}</span>
                        {def.perk && <span style={{ fontSize: 12 }}><GameIcon name="glow" /> {def.perk[lang]}</span>}
                        {sp.perks(r.id).map((line) => (
                          <span key={line} style={{ fontSize: 12 }}><GameIcon name="glow" /> {line}</span>
                        ))}
                        {!r.owned && !r.building && <span className="faint" style={{ fontSize: 12 }}><GameIcon name="construction" /> {sp.needTasks(r.tasks ?? RULES.homePartTasks[r.id] ?? 10)}</span>}
                        {r.owned ? (
                          <span className="faint">{sp.built}</span>
                        ) : r.building ? (
                          buildStatus(r.id, r.building)
                        ) : r.available ? (
                          <button className="btn small primary" onClick={buy(r, def.name[lang])}>
                            <span>{sp.build}</span> <span className="ki">{fmt(r.price, lang)}</span>
                          </button>
                        ) : (
                          <span className="faint" style={{ fontSize: 12 }}>
                            {fmt(r.price, lang)} Ki · {partWhy(r)}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {tab === 'home' && data.build && (
        <div className="manage">
          <b>
            {s.building(homeName(data.build.tier)[lang], data.build.done, data.build.need)}
            <Hint text={t.hintsUi.build} />
          </b>
          <div className="bar" style={{ marginTop: 6 }}>
            <span style={{ width: `${Math.min(100, (data.build.done / Math.max(1, data.build.need)) * 100)}%` }} />
          </div>
        </div>
      )}
      {msg && !reward && <p className="shop-message" role="status">{msg}</p>}
      {preview && <ShopPreview agent={agent} item={preview} list={items.map((i) => i.id)} onPick={setPreview} close={() => setPreview(null)} />}
      <div className={`shop-grid${tab === "glow" ? " effect-grid" : ""}`}>
        {items.map((it) => {
          const def = ITEM_BY_ID.get(it.id);
          const alternative = it.drop && it.remaining === 0
            ? data.items.filter(i => !i.drop && i.slot === it.slot && i.available && i.price <= data.balance)
              .sort((a,b) => Math.abs(a.price-it.price) - Math.abs(b.price-it.price))[0]
            : undefined;
          const slot = it.slot as keyof Wearing;
          const worn = WEARABLE.includes(it.slot) && wearing[slot] === it.id;
          return (
            <div key={it.id} className={`shop-item panel${it.drop ? " shop-limited" : ""}${GLOW.includes(it.slot) ? " effect-card" : ""}${worn ? " effect-card-worn" : ""}`}>
              <div className="shop-picture">
                <ShopThumb id={it.id} color={def?.color ?? '#888'} label={def?.name[lang] ?? it.id} onOpen={() => setPreview(it.id)} />
                {reward === it.id && msg && <RewardReveal id={reward} message={msg} />}
              </div>
              <b>{def?.name[lang] ?? it.id}</b>
              <span className="faint" style={{ fontSize: 12 }}>
                {s.slots[it.slot] ?? sp.slots[it.slot] ?? it.slot}
                {!it.supply && it.remaining != null && ` · ${s.left(it.remaining)}`}
              </span>
              {it.supply && it.remaining != null && (
                <strong className="shop-stock">{it.remaining > 0 ? sp.limitedLeft(it.remaining, it.supply) : sp.limitedSoldOut(it.supply)}</strong>
              )}
              {alternative && <>
                <button className="btn small" onClick={() => {
                  setTab(CLOTHES.includes(it.slot) ? 'look' : GLOW.includes(it.slot) ? 'glow' : 'home');
                  setPreview(alternative.id);
                }}>{t.finds.alternative} · {ITEM_BY_ID.get(alternative.id)?.name[lang]} · {fmt(alternative.price, lang)} Ki</button>
                <small>{t.finds.alternativeNote}</small>
              </>}
              {it.drop && <span className="shop-date">{sp.limitedEnds(monthEnd(it.drop, lang))}</span>}
              {data.deals?.items.includes(it.id) && (
                <span className="chip deal-chip" style={{ alignSelf: 'flex-start' }}>
                  🏷 {t.dealsUi.badge(Math.round(data.deals.discount * 100))}
                  {def && it.id !== 'pagoda_floor' && def.price > it.price && <s className="faint" style={{ marginLeft: 6 }}>{fmt(def.price, lang)}</s>}
                  <Hint text={t.dealsUi.hint(Math.round(data.deals.discount * 100))} />
                </span>
              )}
              {[...sp.perks(it.id), ...sp.gear(it.id)].map((line) => (
                <span key={line} style={{ fontSize: 12 }}><GameIcon name="glow" /> {line}</span>
              ))}
              {<button className="btn small shop-preview-button" onClick={() => setPreview(it.id)}>{WEARABLE.includes(it.slot) && <GameIcon name="preview" />} {WEARABLE.includes(it.slot) ? t.fitting.open : t.life.preview}</button>}
              {it.egg ? (
                <span className="faint" style={{ fontSize: 12 }}>🥚 {s.blocked.still_egg}</span>
              ) : it.owned && WEARABLE.includes(it.slot) ? (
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
                  <span>{s.buy}</span> <span className="ki">{fmt(it.price, lang)}</span>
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
