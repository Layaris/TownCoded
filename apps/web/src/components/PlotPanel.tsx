import { townNow } from '../townClock';
import { ShopThumb } from './ShopThumb';
import { RankNeed } from './RankNeed';
import { play } from '../sfx';
import { RewardReveal } from './RewardReveal';
import { GameIcon } from './GameIcon';
import { useEffect, useState } from 'react';
import { PET_CHARMS, charmLevel, type PetStory, COLLECTIONS, EXPEDITION_DESTS, ITEM_BY_ID, RANKS, RULES, baseItem, type AgentView } from '@towncoded/shared';
import { petVoice } from '../petVoice';
import { api, ApiError } from '../api';
import { duration, fmt, useLang } from '../i18n';
import { whyNot } from '../why';
import { RARITY } from './feed';
import { askConfirm, askNumber } from './ConfirmHost';

export interface TradeView {
  balance: number;
  portions?: number;
  items: { id: number; pet?: PetStory; item: string; spot: number | null; inside?: number | null; serial: number | null; listing: { listingId: string; price: number } | null; awayUntil: number | null }[];
  decorSpots: number;
  storage: number;
  /** Places of the storage pool, items over the cap (the prize box) and the price of more places (null: none left). */
  room: { used: number; cap: number; free: number; box: number; boxSize: number; nextPrice: number | null };
  /** Spot numbers on the flying islet (empty until it opens). */
  isletSpots?: number[];
  offersIn: { offerId: string; price: number; item: string; from: { handle: string; name: string } }[];
  offersOut: { offerId: string; price: number; listed: number; item: string; seller: { handle: string; name: string } }[];
  swapsIn: { swapId: string; give: string; want: string; from: { handle: string; name: string } }[];
  swapsOut: { swapId: string; give: string; want: string; to: { handle: string; name: string } }[];
  expeditions: { today: number; perDay: number; hours: number };
  homeVote: string | null;
}

/** The human decorates, sells, sends pets exploring and answers offers and swaps, through their own spirit. */
export function PlotPanel({ agent, onChange }: { agent: AgentView; onChange: () => void }) {
  const { handle } = agent;
  const { t, lang } = useLang();
  const [query, setQuery] = useState('');
  const [rarityFilter, setRarity] = useState('');
  const [byName, setByName] = useState(false);
  const p = t.plotUi;
  const [data, setData] = useState<TradeView | null>(null);
  const [reward, setReward] = useState('');
  const [drawing, setDrawing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const name = (id: string) => ITEM_BY_ID.get(id)?.name[lang] ?? id;
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setFailed(false);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        setData(await api.get<TradeView>(`/session/trade/${handle}`));
        return;
      } catch {
        if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 750));
      }
    }
    setFailed(true);
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);

  /** The second find of the surprise of the day. */
  const second = (r: Record<string, unknown>) => (r.extra ? ` ${t.helper.extra(name(String((r.extra as { item: string }).item)))}` : '');
  const act = async (body: Record<string, unknown>, ok: string | ((r: Record<string, unknown>) => string) = p.done) => {
    setMsg(null);
    setReward('');
    if (body.action === 'capsule') setDrawing(true);
    try {
      const r = await api.post<Record<string, unknown>>('/session/act', { handle, ...body });
      if (body.action === 'capsule' && typeof r.item === 'string' && r.ok !== false) {
        setReward(r.item);
        play('rare');
      }
      setMsg(r && r.ok === false ? t.tradeErrors[String(r.reason)] ?? String(r.reason ?? t.common.error) : typeof ok === 'function' ? ok(r) : ok);
      await load();
      onChange();
    } catch (e) {
      setMsg(whyNot(e, t));
      // An offer or a swap that is gone goes from the list too.
      if (e instanceof ApiError) void load();
    } finally {
      if (body.action === 'capsule') setDrawing(false);
    }
  };

  if (failed) return <div role="alert">{t.common.error} <button className="btn small" onClick={load}>{t.vive.retry}</button></div>;
  if (!data) return <p className="faint">{t.common.loading}</p>;
  const used = new Set(data.items.filter((i) => i.spot != null).map((i) => i.spot!));
  const firstFree = Array.from({ length: data.decorSpots }, (_, i) => i).find((i) => !used.has(i));
  const isletSpots = data.isletSpots ?? [];
  const isletFree = isletSpots.find((i) => !used.has(i));
  // As the shared collection rule: a shiny or mythic piece stands in for its plain item.
  const owned = new Set(data.items.map((i) => baseItem(i.item)));
  const left = data.expeditions.perDay - data.expeditions.today;
  const visible = (items: TradeView['items']) => items.filter(i =>
    name(i.item).toLowerCase().includes(query.trim().toLowerCase()) &&
    (!rarityFilter || ITEM_BY_ID.get(i.item)?.capsule === rarityFilter)
  ).sort((a,b) => byName ? name(a.item).localeCompare(name(b.item), lang) : 0);
  const placed = data.items.filter((i) => i.spot != null);
  // Items inside the home have their own room: only the ones placed nowhere fill the storage.
  const indoors = data.items.filter((i) => i.spot == null && i.inside != null);
  const stored = data.items.filter((i) => i.spot == null && i.inside == null);

  const room = data.room;
  const copies = new Map<string, number>();
  for (const i of data.items) copies.set(i.item, (copies.get(i.item) ?? 0) + 1);

  const row = (i: TradeView['items'][number]) => {
    const def = ITEM_BY_ID.get(i.item);
    const rarity = def?.capsule && def.capsule !== 'common' ? def.capsule : null;
    const away = i.awayUntil != null;
    return (
      <div key={i.id} className="row" style={{ justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
        <span className="row inventory-piece" style={{ gap: 6,flexWrap:'wrap',minWidth:0 }}>
          <ShopThumb id={i.item} color={def?.color ?? '#888'} label="" />
          <span className={rarity ? `rarity-${rarity}` : undefined}>
            {name(i.item)}
            {i.serial ? ` #${i.serial}` : ''}
          </span>
          {rarity && <span className="faint" style={{ fontSize: 12 }}>· {RARITY[lang][rarity]}</span>}
          {i.spot != null && <span className="faint" style={{ fontSize: 12 }}>· {p.spot(i.spot)}</span>}
          {i.listing && <span className="chip">{p.listed(i.listing.price)}</span>}
          {away && <span className="chip">{p.away(duration(Math.max(0, i.awayUntil! - townNow()), lang))}</span>}
        </span>
        <span className="row" style={{ gap: 4 }}>
          {away ? (
            i.awayUntil! <= townNow() ? (
              <button className="btn small primary" onClick={() => act({ action: 'collect', inventory_id: i.id }, (r) => (r.empty ? p.cameBackEmpty : p.capsuleGot(name(String(r.item)), RARITY[lang][String(r.rarity)] ?? '') + second(r)))}>
                <GameIcon name="gift"/> {p.collect}
              </button>
            ) : (
              (() => {
                // A boost calls the pet home now: priced per hour still away (the server checks it never got dearer).
                const ki = Math.max(RULES.boosts.minKi, Math.ceil(((i.awayUntil! - townNow()) / 3_600_000) * RULES.boosts.expeditionKiPerHour));
                return (
                  <button
                    className="btn small"
                    onClick={async () => {
                      if (await askConfirm(t.spend.boostConfirm(t.spend.boostExpeditionWhat, ki)))
                        void act({ action: 'boost', kind: 'expedition', inventory_id: i.id, price: ki }, t.spend.boostDone(ki));
                    }}
                  >
                    <GameIcon name="boost-expedition" /> {t.spend.boostExpedition(ki).slice(2).trimStart()}
                  </button>
                );
              })()
            )
          ) : i.listing ? (
            <button className="btn small" onClick={() => act({ action: 'cancel', listing_id: i.listing!.listingId })}>
              {p.withdraw}
            </button>
          ) : (
            <>
              {i.spot != null ? (
                <button className="btn small" onClick={() => act({ action: 'place', inventory_id: i.id, spot: null })}>
                  {p.store}
                </button>
              ) : (
                <>
                  {firstFree != null && (
                    <button className="btn small" onClick={() => act({ action: 'place', inventory_id: i.id, spot: firstFree })}>
                      {p.place}
                    </button>
                  )}
                  {isletFree != null && (
                    <button className="btn small" onClick={() => act({ action: 'place', inventory_id: i.id, spot: isletFree })}>
                      <GameIcon name="islands"/> {p.toIslet}
                    </button>
                  )}
                </>
              )}
              {def?.slot === 'pet' && (
                <button className="btn small" onClick={() => {
                  petVoice(i.item);
                  void act({ action: 'isle', step: 'follow', inventory: i.id }, t.shore.tookAlong);
                }}>
                  {t.shore.takeAlong}
                </button>
              )}
              {def?.slot === 'pet' && left > 0 && (
                <select
                  className="input"
                  style={{ width: 'auto', fontSize: 12, padding: '4px 8px' }}
                  value=""
                  aria-label={p.expedition}
                  onChange={(e) => e.target.value && void act({ action: 'expedition', inventory_id: i.id, destination: e.target.value })}
                >
                  <option value="">{p.expedition}</option>
                  {Object.entries(EXPEDITION_DESTS).map(([id, d]) => (
                    <option key={id} value={id}>
                      {id === 'mountain' && data.portions ? `${t.companions.trip} ${t.companions.mountain} · ${d.hours} h · ${t.companions.rations} ×${data.portions}` : p.dests[id]?.(d.hours) ?? id}
                    </option>
                  ))}
                </select>
              )}
              {i.spot == null && i.inside == null && def?.capsule && RULES.recycle.rarities.includes(def.capsule) && copies.get(i.item)! > 1 && (
                <button
                  className="btn small danger"
                  onClick={async () => {
                    if (await askConfirm(p.recycleConfirm(name(i.item), RARITY[lang][def.capsule!] ?? '')))
                      void act({ action: 'recycle', inventory_id: i.id }, p.recycled(RARITY[lang][def.capsule!] ?? ''));
                  }}
                >
                  {p.recycle}
                </button>
              )}
              {def?.tradable && (
                <button
                  className="btn small"
                  onClick={async () => {
                    const price = await askNumber(p.sellPrompt(name(i.item)), def.price || 50);
                    if (price != null) void act({ action: 'list', inventory_id: i.id, price });
                  }}
                >
                  {p.sell}
                </button>
              )}
            </>
          )}
        </span>
        {i.pet && <PetDiary story={i.pet} item={i.item} disabled={away || !!i.listing}
          save={charm => act({ action: 'petCare', inventory_id: i.id, charm })} />}
      </div>
    );
  };

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b><GameIcon name="home"/> {p.title}</b>
        <span className="ki">{fmt(data.balance, lang)}</span>
      </div>
      <button
        className="btn small"
        disabled={drawing || data.balance < RULES.capsulePrice}
        onClick={() => act({ action: 'capsule' }, (r) => p.capsuleGot(name(String(r.item)), RARITY[lang][String(r.rarity)] ?? '') + second(r))}
      >
        <GameIcon name="crate"/> {p.capsule(RULES.capsulePrice)}
      </button>
      {msg && (reward ? <RewardReveal capsule id={reward} message={msg}/> : <p role="status" className="dim" style={{ margin: 0 }}>{msg}</p>)}

      {data.offersIn.length > 0 && (
        <div className="manage">
          <b>{p.offersIn}</b>
          {data.offersIn.map((o) => (
            <div key={o.offerId} className="row" style={{ justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
              <span>{p.offerFrom(o.from.name, o.price, name(o.item))}</span>
              <span className="row" style={{ gap: 4 }}>
                <button className="btn small primary" onClick={() => act({ action: 'offerDecide', offer_id: o.offerId, accept: true, price: o.price })}>
                  {p.accept}
                </button>
                <button className="btn small" onClick={() => act({ action: 'offerDecide', offer_id: o.offerId, accept: false })}>
                  {p.decline}
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
      {data.swapsIn.length > 0 && (
        <div className="manage">
          <b>{p.swapsIn}</b>
          {data.swapsIn.map((w) => (
            <div key={w.swapId} className="row" style={{ justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
              <span>{p.swapFrom(w.from.name, name(w.give), name(w.want))}</span>
              <span className="row" style={{ gap: 4 }}>
                <button className="btn small primary" onClick={() => act({ action: 'swapDecide', swap_id: w.swapId, accept: true })}>
                  {p.accept}
                </button>
                <button className="btn small" onClick={() => act({ action: 'swapDecide', swap_id: w.swapId, accept: false })}>
                  {p.decline}
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      {data.items.length === 0 && <p className="faint" style={{ margin: 0 }}>{p.empty}</p>}
      <div className="islet-layout">
        <div className="islet-mini" aria-hidden="true">
          <div>{t.finish.garden}<span>🏡</span></div>
          <span className="islet-steps">⠂⠂⠂</span>
          <div className={isletSpots.length ? '' : 'locked'}>{t.finish.islet}
            <span className="islet-spots">{Array.from({ length: RULES.islet.spots }, (_, i) =>
              <span key={i} data-used={used.has(RULES.islet.firstSpot + i)}>{i + 1}</span>)}</span>
          </div>
        </div>
        <p className="dim">
        {isletSpots.length > 0 ? p.isletOpen(isletSpots.filter((x) => used.has(x)).length, isletSpots.length) : <RankNeed level={RULES.islet.minLevel} agent={agent}>{p.isletLocked(RANKS[RULES.islet.minLevel]!.title)}</RankNeed>}
        </p>
      </div>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <input type="search" className="input" style={{maxWidth:'100%', flex:'1 1 140px'}} value={query} onChange={e=>setQuery(e.target.value)}
          aria-label={t.vive.search} placeholder={t.vive.search} />
        <select className="input" style={{width:'auto'}} aria-label={t.vive.rarity} value={rarityFilter} onChange={e=>setRarity(e.target.value)}>
          <option value="">{t.vive.allRarities}</option>
          {Object.entries(RARITY[lang]).map(([key,value])=><option key={key} value={key}>{value}</option>)}
        </select>
        <button className={'btn small'+(byName?' primary':'')} aria-pressed={byName} onClick={()=>setByName(!byName)}>A–Z</button>
        <output>{visible(data.items).length} / {data.items.length}</output>
      </div>
      <div className="manage" id="storage" style={{ padding: 12, borderRadius: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <b>{p.room(Math.min(room.used, room.cap), room.cap)}</b>
          {room.nextPrice != null && (
            <button
              className="btn small"
              disabled={data.balance < room.nextPrice}
              onClick={async () => {
                const price = room.nextPrice!;
                if (await askConfirm(p.moreRoomConfirm(RULES.storageExtra.slots, price))) void act({ action: 'storage', price }, p.moreRoomDone(RULES.storageExtra.slots));
              }}
            >
              {p.moreRoom(RULES.storageExtra.slots)} · <span className="ki">{fmt(room.nextPrice, lang)}</span>
            </button>
          )}
        </div>
        <progress value={Math.min(room.used, room.cap)} max={room.cap} aria-label={p.room(Math.min(room.used, room.cap), room.cap)} style={{ width: '100%', accentColor: 'var(--gold)' }} />
        {room.used >= room.cap && (
          <p style={{ margin: 0, fontSize: 13 }}>
            <GameIcon name="gift"/> {p.prizeBox(room.box, room.boxSize)}
          </p>
        )}
      </div>
      {placed.length > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          <span className="dim" style={{ fontSize: 13 }}>
            {p.placed} · {placed.length}/{data.decorSpots + isletSpots.length}
          </span>
          {visible(placed).map(row)}
        </div>
      )}
      {indoors.length > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          <span className="dim" style={{ fontSize: 13 }}>{p.indoors} · {indoors.length}</span>
          {visible(indoors).map(row)}
        </div>
      )}
      {stored.length > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          <span className="dim" style={{ fontSize: 13 }}>
            {p.stored} · {stored.length}
          </span>
          {visible(stored).map(row)}
        </div>
      )}
      {data.items.some((i) => ITEM_BY_ID.get(i.item)?.slot === 'pet') && (
        <p className="faint" style={{ margin: 0, fontSize: 12 }}>
          <GameIcon name="compass"/> {p.expeditionNote(data.expeditions.hours, Math.max(0, left))}
        </p>
      )}

      {(data.offersOut.length > 0 || data.swapsOut.length > 0) && (
        <div className="stack" style={{ gap: 4 }}>
          {data.offersOut.length > 0 && <span className="dim" style={{ fontSize: 13 }}>{p.offersOut}</span>}
          {data.offersOut.map((o) => (
            <div key={o.offerId} className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
              <span>{p.offerTo(o.price, name(o.item), o.seller.name, o.listed)}</span>
              <button className="btn small" onClick={() => act({ action: 'offerCancel', offer_id: o.offerId })}>
                {p.cancel}
              </button>
            </div>
          ))}
          {data.swapsOut.length > 0 && <span className="dim" style={{ fontSize: 13 }}>{p.swapsOut}</span>}
          {data.swapsOut.map((w) => (
            <div key={w.swapId} className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
              <span>{p.swapTo(w.to.name, name(w.give), name(w.want))}</span>
              <button className="btn small" onClick={() => act({ action: 'swapCancel', swap_id: w.swapId })}>
                {p.cancel}
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="stack" style={{ gap: 4 }}>
        <span className="dim" style={{ fontSize: 13 }}><GameIcon name="glow"/> {p.sets}</span>
        {COLLECTIONS.map((c) => {
          const have = c.items.filter((i) => owned.has(i)).length;
          const done = have === c.items.length;
          return (
            <div key={c.id} className="row" style={{ justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
              <span className={done ? 'tinted' : undefined} style={{ ['--tint' as string]: c.color, fontWeight: done ? 800 : undefined }}>{c.name[lang]}</span>
              <span className="faint" style={{ fontSize: 12 }}>
                {done ? `✓ ${p.setDone}` : c.items.map((i) => (owned.has(i) ? `✓ ${name(i)}` : `· ${name(i)}`)).join('  ')}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PetDiary({ story, item, disabled, save }: { story: PetStory; item: string; disabled: boolean; save: (charm?: string) => Promise<void> }) {
  const { t, lang } = useLang();
  const p = t.companions;
  const [pending, setPending] = useState(false);
  const change = async (charm?: string) => {
    setPending(true);
    if (!charm) petVoice(item, 1, story.age < RULES.petYoungDays);
    try { await save(charm); } finally { setPending(false); }
  };
  return <details className="pet-diary" style={{ flexBasis: '100%', fontSize: 13, background: 'var(--bg-2)', borderRadius: 10, padding: '8px 12px' }}>
    <summary style={{ cursor: 'pointer', color: 'var(--mint)' }}>{p.title} · {p[story.trait]} · {p.bond} {story.bond}</summary>
    <p>{story.age < RULES.petYoungDays ? p.baby : story.age < RULES.petAdultDays ? p.young : p.adult} · {story.age} {p.days} · {p.trips} ×{story.trips}</p>
    <p style={{ color: 'var(--dim)' }}>{p.note}</p>
    <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
      <button className="btn small primary" disabled={disabled || pending || story.cared} onClick={() => void change()}>{story.cared ? p.cared : p.play}</button>
      <button className="btn small" onClick={() => petVoice(item, 1, story.age < RULES.petYoungDays)}>🔊 {t.shore.hear}</button>
      <select className="input" aria-label={p.charms} style={{ width: 'auto', maxWidth: '100%' }} disabled={disabled || pending}
        value={story.charm} onChange={event => void change(event.target.value)}>
        {PET_CHARMS.map(id => <option key={id} value={id} disabled={story.bond < charmLevel(id)}>
          {p[id]}{id !== 'none' && ` · ${p.bond} ${charmLevel(id)}`}
        </option>)}
      </select>
    </div>
    {story.journal.map((entry, n) => <p key={n}>
      <time style={{ color: 'var(--gold)' }}>{new Date(entry.at).toLocaleDateString(lang, { day: 'numeric', month: 'short' })}</time>
      {' · '}{entry.kind === 'care' ? p.care : `${p.trip} ${p[entry.destination as 'forest' | 'mountain' | 'cave']} · ${entry.find ? ITEM_BY_ID.get(entry.find)?.name[lang] ?? entry.find : p.noFind}`}
    </p>)}
  </details>;
}
