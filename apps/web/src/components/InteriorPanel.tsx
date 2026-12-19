import { HomePhotos, HomeStudio } from './HomeStudio';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { FISH, HOME_ROOMS, ITEM_BY_ID, RULES, type AgentView } from '@towncoded/shared';
import { api, ApiError, type Interior } from '../api';
import { useLang } from '../i18n';
import { RoomIcon } from './GameIcon';

const InteriorStage = lazy(() => import('../three/InteriorStage').then((m) => ({ default: m.InteriorStage })));

interface TradeItem {
  id: number;
  item: string;
  spot: number | null;
}

/** The home seen from inside. Owners (editable) choose what goes in each slot; visitors just look. */
export function InteriorPanel({ handle, editable = false, agent = null, walk = false, onPurchase }: { onPurchase?: () => void; handle: string; editable?: boolean; agent?: AgentView | null; walk?: boolean }) {
  const { t, lang } = useLang();
  const h = t.interior;
  const shutter = useRef<(() => string) | null>(null);
  const [plan, setPlan] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [album,setAlbum] = useState<Record<string,number>>({});
  const [selected,setSelected] = useState<string | null>(null);
  const [saving,setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    if (editable) api.get<{album:Record<string,number>}>(`/session/activities/${handle}`).then(r => { if (active) setAlbum(r.album); }).catch(() => {});
    return () => { active = false; };
  },[editable,handle]);
  const [floorChoice, setFloor] = useState(0);
  const [roomChoice, setRoom] = useState<string | null>(null);
  const [data, setData] = useState<Interior | null>(null);
  const [failed, setFailed] = useState(false);
  const [owned, setOwned] = useState<TradeItem[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  // Each load has a number: an answer for an older load (another spirit, or a retry since) is dropped.
  const loadNo = useRef(0);
  const load = () => {
    const no = ++loadNo.current;
    setFailed(false);
    api
      .get<Interior>(`/interior/${handle}`)
      .then((r) => no === loadNo.current && setData(r))
      .catch(() => {
        if (no === loadNo.current) setFailed(true);
      });
    if (editable)
      api
        .get<{ items: TradeItem[] }>(`/session/trade/${handle}`)
        .then((r) => no === loadNo.current && setOwned((r.items ?? []).filter((i) => ['decor', 'pet'].includes(ITEM_BY_ID.get(i.item)?.slot ?? ''))))
        .catch(() => no === loadNo.current && setOwned([]));
  };
  useEffect(() => {
    // Another spirit: nothing of the previous home stays on screen while the new one loads.
    setData(null);
    setFloor(0);
    setRoom(null);
    load();
    return () => {
      loadNo.current++;
    };
  }, [handle, editable]);

  const put = async (inventoryId: number, slot: number | null) => {
    setMsg(null);
    try {
      await api.post('/session/act', { handle, action: 'inside', inventory_id: inventoryId, slot });
      load();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : t.common.error);
    }
  };

  if (!data)
    return failed ? (
      <div className="stack" role="alert" style={{ gap: 6 }}>
        <p className="error" style={{ margin: 0 }}>{t.common.error}</p>
        <button className="btn small" onClick={load}>
          {t.common.retry}
        </button>
      </div>
    ) : (
      <p className="faint" role="status" style={{ margin: 0 }}>{t.common.loading}</p>
    );
  const fish = data.aquarium ?? [];
  const info = fish.find(f => f.entry === selected);
  const toggle = async (id: string) => {
    if (saving) return;
    setSaving(true);
    try {
      const ids = fish.map(f => f.entry);
      await api.post('/session/act',{handle,action:'aquarium',fish:ids.includes(id) ? ids.filter(x => x !== id) : [...ids,id]});
      setData(await api.get<Interior>(`/interior/${handle}`));
      setMsg(null);
    } catch (e) { setMsg(e instanceof ApiError ? e.message : t.common.error); }
    finally { setSaving(false); }
  };
  const inside = new Map(data.items.map((i) => [i.slot, i]));
  // Keep saved slot IDs for the editor and remap only the currently visible room for its stage.
  const places: { slot: number; room: string | null; n: number }[] = [
    ...Array.from({ length: data.slots }, (_, i) => ({ slot: i, room: null, n: i + 1 })),
    ...(data.rooms ?? []).flatMap((r) => Array.from({ length: r.slots }, (_, i) => ({ slot: r.firstSlot + i, room: r.id, n: i + 1 }))),
  ];
  const floors = [0, ...new Set(data.floors ?? [])].sort((a, b) => a - b);
  const floor = floors.includes(floorChoice) ? floorChoice : 0;
  const rooms = (data.rooms ?? []).filter((room) => room.floor === floor);
  const room = rooms.find((r) => r.id === roomChoice) ?? (floor === 0 ? null : rooms[0] ?? null);
  const roomId = room?.id ?? null;
  const visiblePlaces = places.filter((place) => place.room === roomId && (room || floor === 0));
  const order = new Map(visiblePlaces.map((p, i) => [p.slot, i]));
  const hasAquariumRoom = (data.rooms ?? []).some((r) => r.id === 'room_aquarium');
  const visibleFish = roomId === 'room_aquarium' || (!hasAquariumRoom && floor === 0 && !room) ? fish : [];
  const stageItems = data.items.filter((i) => order.has(i.slot)).map((i) => ({ ...i, slot: order.get(i.slot)! }));
  const tankSize = data.aquariumSize ?? RULES.aquariumFish;
  const insideIds = new Set(data.items.map((i) => i.inventoryId));
  const free = owned.filter((o) => !insideIds.has(o.id));
  return (
    <div className="stack" style={{ gap: 8 }}>
      {(floors.length > 1 || (data.rooms?.length ?? 0) > 0) && (
        <div className="stack interior-nav">
          <div className="row" role="group" aria-label={t.spend.tabRooms}>
            {floors.map((level) => (
              <button key={level} type="button" className={`btn small${floor === level ? ' primary' : ''}`}
                aria-pressed={floor === level} onClick={() => { setFloor(level); setRoom(null); }}>
                {t.spend.floorLabel(level)}
              </button>
            ))}
          </div>
          {(rooms.length > 0 || floor === 0) && (
            <div className="row" role="group" aria-label={t.spend.roomsInside}>
              {floor === 0 && (
                <button type="button" className={`btn small${!room ? ' primary' : ''}`} aria-pressed={!room} onClick={() => setRoom(null)}>
                  {t.spend.mainRoom}
                </button>
              )}
              {rooms.map((r) => {
                const def = HOME_ROOMS.find((candidate) => candidate.id === r.id);
                return (
                  <button key={r.id} type="button" className={`btn small${r.id === roomId ? ' primary' : ''}`}
                    aria-pressed={r.id === roomId} onClick={() => setRoom(r.id)}>
                    <RoomIcon id={r.id} fallback={def?.icon ?? ''} /> {def?.name[lang] ?? r.id}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      {editable && data.studio && <HomeStudio key={handle} handle={handle} data={data.studio} load={load} onPurchase={onPurchase}/>}
      <div className="row" style={{ flexWrap:'wrap', gap:6 }}>
        <button className="btn small" aria-pressed={plan} onClick={() => setPlan(!plan)}><RoomIcon id="map" fallback="" /> {plan ? t.studio.orbit : t.studio.plan}</button>
        {data.studio?.trophy && <span><RoomIcon id="trophy" fallback=""/> {t.clanHall.fishingTrophy} · {new Date(data.studio.trophy).toLocaleDateString(lang)}</span>}
      </div>
      <div className={`interior-stage${walk ? ' walk' : ''}`}>
        <Suspense fallback={<p className="faint" style={{ margin: 0, padding: 16 }}>{t.common.loading}</p>}>
          <InteriorStage key={roomId ?? floor} fish={visibleFish} onFish={setSelected} items={stageItems}
            slots={visiblePlaces.length} room={roomId} agent={agent} walk={walk} plan={plan}
            lamp={data.studio?.style.lamp} trophy={!!data.studio?.trophy && !room && floor === 0} shutter={shutter}
            onSlot={local => {
              const slot = visiblePlaces[local]?.slot;
              if (slot == null) return;
              setPicked(slot);
              if (editable && plan) document.getElementById(`slot-${handle}-${slot}`)?.focus();
            }} />
        </Suspense>
      </div>
      <p className="faint" style={{ margin: 0, fontSize: 12 }}>
        {h.slots(data.items.length, places.length)}
        {(data.rooms?.length ?? 0) > 0 && ` · ${t.spend.roomsInside}: ${data.rooms!.map((r) => HOME_ROOMS.find((x) => x.id === r.id)?.icon ?? '').join(' ')}`}
        {walk && !plan ? ` · ${h.turn}` : ''}
      </p>
      {picked != null && order.has(picked) && <p role="status" style={{margin:0}}>
        {h.slot(order.get(picked)! + 1)} · {ITEM_BY_ID.get(inside.get(picked)?.item ?? '')?.name[lang] ?? h.empty}
      </p>}
      <HomePhotos key={handle} handle={handle} shutter={shutter}/>
      {(editable || fish.length > 0) && <section className="stack"><b>{t.life.tank}</b>
        {editable && <><small>{t.life.fish}</small><div className="row" style={{flexWrap:'wrap'}}>
          {FISH.filter(f => album[f.id]).map(f => {
            const checked = fish.some(s => s.entry === f.id);
            return <label key={f.id}><input type="checkbox" checked={checked} disabled={saving || (!checked && fish.length >= tankSize)} onChange={() => void toggle(f.id)} />{f.icon} {f.name[lang]}</label>;
          })}
        </div></>}
        <div className="row">{fish.map(s => <button key={s.entry} className="btn small" onClick={() => setSelected(s.entry)}>{FISH.find(f => f.id === s.entry)?.name[lang]}</button>)}</div>
        {info && <small role="status">{FISH.find(f => f.id === info.entry)?.name[lang]} · {t.life.first} {new Date(info.first_at).toLocaleDateString(lang)} {info.island && '· '+info.island}</small>}
      </section>}
      {editable && (
        <div className="stack" style={{ gap: 6 }}>
          {places.map(({ slot, room, n }) => {
            const cur = inside.get(slot);
            const def = room ? HOME_ROOMS.find((r) => r.id === room) : null;
            return (
              <label key={slot} className="row" style={{ gap: 6 }}>
                <span className="dim" style={{ minWidth: 64, fontSize: 13 }}>{def ? <><RoomIcon id={def.id} fallback={def.icon} /> {def.name[lang]} · {n}</> : h.slot(n)}</span>
                <select
                  className="input"
                  style={{ flex: 1, minWidth: 0 }}
                  id={`slot-${handle}-${slot}`}
                  value={cur ? String(cur.inventoryId) : ''}
                  onChange={(e) => (e.target.value ? put(Number(e.target.value), slot) : cur && put(cur.inventoryId, null))}
                >
                  <option value="">{h.empty}</option>
                  {cur && <option value={cur.inventoryId}>{ITEM_BY_ID.get(cur.item)?.name[lang] ?? cur.item}</option>}
                  {free.map((o) => (
                    <option key={o.id} value={o.id}>
                      {ITEM_BY_ID.get(o.item)?.name[lang] ?? o.item}
                      {o.spot != null ? ` · ${h.fromGarden}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
          {owned.length === 0 && <p className="faint" style={{ margin: 0, fontSize: 13 }}>{h.nothing}</p>}
        </div>
      )}
      {msg && <p className="dim" style={{ margin: 0 }}>{msg}</p>}
    </div>
  );
}
