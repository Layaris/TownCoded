import { useReducedMotion } from '../three/useReducedMotion';
import { detailedGraphics } from '../three/graphics';
import { play } from '../sfx';
import { HomePhotos, HomeStudio } from './HomeStudio';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { arrangeRoom, HOME_POSE, type FurniturePose, FISH, HOME_ROOMS, ITEM_BY_ID, RULES, type AgentView } from '@towncoded/shared';
import { api, ApiError, type Interior } from '../api';
import { useLang } from '../i18n';
import { RoomIcon } from './GameIcon';

import './atelier.css';
const Bamboo = lazy(() => import('./Bamboo'));
const Sashiko = lazy(() => import('./Sashiko'));
const InteriorStage = lazy(() => import('../three/InteriorStage').then((m) => ({ default: m.InteriorStage })));

interface TradeItem {
  id: number;
  item: string;
  spot: number | null;
}

/** The home seen from inside. Owners (editable) choose what goes in each slot; visitors just look. */
export function InteriorPanel({ owner, visitor, handle, editable = false, agent = null, walk = false, onPurchase }: { owner?: boolean; visitor?: string | null; onPurchase?: () => void; handle: string; editable?: boolean; agent?: AgentView | null; walk?: boolean }) {
  const { t, lang } = useLang();
  const [tool, open] = useState<'bamboo'|'thread'>();
  const reduced=useReducedMotion();
  const [lite]=useState(()=>{try{return localStorage.getItem('tc_quality')==='lite';}catch{return false;}});
  const animate=detailedGraphics && !reduced && !lite;
  const [book, unfold] = useState(walk ? 1 : 0);
  const it = lang === 'it';
  const h = t.interior;
  const shutter = useRef<(() => string) | null>(null);
  const [plan, setPlan] = useState(false);
  const [draft,move]=useState<{slot:number;pose:FurniturePose}>();
  const [trigger,activate]=useState(0);
  const [inspect,inspectItem]=useState<number>();
  const [light,setLight]=useState<'lantern'|'moon'|'daylight'>();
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
    setData(null); open(undefined);
    setPicked(null); move(undefined); inspectItem(undefined); setLight(undefined);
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
  const poses=data.studio?.style.poses ?? {};
  const chosen=picked!=null && order.has(picked) ? picked : null;
  const pose=chosen!==null ? (draft?.slot===chosen ? draft.pose : poses[chosen]) ?? HOME_POSE : HOME_POSE;
  const occupied = new Set(inside.keys());
  const layout = (p: FurniturePose) => chosen === null ? null :
    arrangeRoom(poses,room?.firstSlot ?? 0,visiblePlaces.length,chosen,p,occupied);
  const fits = (p: FurniturePose) => layout(p) !== null;
  const preview = plan && draft?.slot === chosen ? layout(pose) ?? poses : poses;
  const tryMove = (next: FurniturePose) => {
    if (chosen === null || saving) return;
    if (fits(next)) { move({slot:chosen,pose:next}); setMsg(null); }
    else setMsg(t.arrange.blocked);
  };
  const place=async()=>{
    if(chosen===null || !fits(pose) || saving)return;
    setSaving(true);setMsg(null);
    try{
      await api.post('/session/act',{handle,action:'studio',step:'arrange',index:chosen,value:pose});
      setData({...data,studio:data.studio && {...data.studio,style:{...data.studio.style,poses:preview}}});
      move(undefined);
      load();
    }catch{setMsg(t.arrange.blocked);load();}
    finally{setSaving(false);}
  };
  const displayed=chosen!=null && inspect===chosen ? inside.get(chosen)?.item : undefined;
  const action=displayed && ITEM_BY_ID.get(displayed)?.slot==='pet'?'pet':displayed==='wind_chime'?'chime':
    /lantern|arcade/.test(displayed??'')?'light':'rotate';
  const interact=()=>{
    activate(n=>n+1);
    if(action!=='rotate')play(action==='pet'?'plant':'lantern');
  };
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
      {editable && data.studio && <HomeStudio key={`studio-${handle}`} handle={handle} data={data.studio} load={load} onPurchase={onPurchase}/>}
      <div className="row" style={{ flexWrap:'wrap', gap:6 }}>
        <button className="btn small" aria-pressed={plan} onClick={() => {move(undefined); inspectItem(undefined); setPlan(!plan);}}><RoomIcon id="map" fallback="" /> {plan ? t.studio.orbit : t.studio.plan}</button>
        {data.studio?.trophy && <span><RoomIcon id="trophy" fallback=""/> {t.clanHall.fishingTrophy} · {new Date(data.studio.trophy).toLocaleDateString(lang)}</span>}
      </div>
      <div className="atelier-row">
        {animate && !room && floor===0 && !plan && <button className="btn small" onClick={()=>{inspectItem(undefined);unfold(n=>n+1);}}>{it?'Casa a libro':'Paper house'}</button>}
        <button className="btn small" aria-pressed={tool==='bamboo'} onClick={()=>open(tool==='bamboo'?undefined:'bamboo')}>
          {data.studio?.exhibit ? (it?'Sfida della casa':'Home challenge') : (it?'Circuito di bambù':'Bamboo circuit')}
        </button>
        {(editable || owner) && agent && <button className="btn small" aria-pressed={tool==='thread'} onClick={()=>open(tool==='thread'?undefined:'thread')}>{it?'Ricamo sashiko':'Sashiko embroidery'}</button>}
      </div>
      {tool && <div className="atelier"><Suspense fallback={t.common.loading}>
        {tool==='bamboo' ? <Bamboo handle={handle} visitor={visitor} mine={!!owner || editable} exhibit={data.studio?.exhibit}
          grove={data.items.some(i=>i.item==='bamboo') || owned.some(i=>i.item==='bamboo')} onChange={load}/> :
          agent && <Sashiko agent={agent} initial={data.studio?.stitch} onChange={()=>{load();onPurchase?.();}}/>}
      </Suspense></div>}
      <div className={`interior-stage${walk ? ' walk' : ''}${walk && lite ? ' home-fade' : ''}`}>
        <Suspense fallback={<p className="faint" style={{ margin: 0, padding: 16 }}>{t.common.loading}</p>}>
          <InteriorStage book={animate && !room && floor===0 ? book : 0} key={roomId ?? floor} fish={visibleFish} onFish={setSelected} items={stageItems}
            slots={visiblePlaces.length} room={roomId} agent={agent} walk={walk} plan={plan}
            trigger={trigger} interact={interact}
            active={editable && chosen!=null ? order.get(chosen) : undefined}
            onMove={editable && chosen!=null ? (x,z)=>tryMove({x,z,turn:pose.turn}) : undefined}
            poses={visiblePlaces.map(p=>preview[p.slot])}
            inspect={!plan && chosen!=null && inspect===chosen && inside.has(chosen) ? order.get(chosen) : undefined}
            lamp={light ?? data.studio?.style.lamp} trophy={!!data.studio?.trophy && !room && floor === 0} shutter={shutter}
            onSlot={local => {
              const slot = visiblePlaces[local]?.slot;
              if (slot == null) return;
              if (editable && plan && chosen !== null && chosen !== slot && !inside.has(slot)) {
                const source = order.get(chosen)!;
                const dest = preview[slot] ?? HOME_POSE;
                tryMove({
                  x: dest.x + (Math.floor(local / 2) - Math.floor(source / 2)) * (room ? 14.5 : 14),
                  z: dest.z + (local % 2 - source % 2) * (room ? 8 : 12),
                  turn: pose.turn,
                });
                return;
              }
              move(undefined); inspectItem(undefined); setPicked(slot);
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
      {editable && plan && <section className="stack">
        <b>{t.arrange.title}</b>
        <small>{t.freeRoom}</small>
        {msg===t.arrange.blocked && <small role="alert">{msg}</small>}
        <div className="row" style={{flexWrap:'wrap'}}>
          {visiblePlaces.map((p,i)=><button key={p.slot} className="btn small" aria-pressed={chosen===p.slot}
            onClick={()=>{setPicked(p.slot);move(undefined);}}>{h.slot(i+1)}</button>)}
        </div>
        {chosen!==null && <div className="row" style={{flexWrap:'wrap',gap:6}}>
          {([[-1,0,'←'],[0,-1,'↑'],[0,1,'↓'],[1,0,'→'],[0,0,t.arrange.turn],[0,0,t.arrange.reset]] as const).map(([x,z,label],i)=>{
            const next=i===5?HOME_POSE:{x:pose.x+x,z:pose.z+z,turn:(pose.turn+Number(i===4))%4};
            return <button key={label} className="btn small" aria-label={i<4?t.arrange.move+' '+label:label}
              disabled={saving||!fits(next)} onClick={()=>{setMsg(null);move({slot:chosen,pose:next});}}>{label}</button>;
          })}
          <output>X {Number(pose.x.toFixed(2))} · Z {Number(pose.z.toFixed(2))} · {pose.turn*90}°</output>
          <button className="btn small primary" disabled={saving||draft?.slot!==chosen||!fits(pose)} onClick={place}>{t.arrange.apply}</button>
        </div>}
      </section>}
      {!plan && <div className="row" style={{flexWrap:'wrap'}}>
        <button className="btn small" aria-pressed={light!=null}
          onClick={()=>setLight(!light?'lantern':light==='lantern'?'moon':light==='moon'?'daylight':undefined)}>{t.arrange.preview}</button>
        {chosen!==null && inside.has(chosen) && <button className="btn small" onClick={()=>{activate(0);inspectItem(inspect===chosen?undefined:chosen);}}>
          {inspect===chosen?t.arrange.normal:t.arrange.inspect}
        </button>}
        {displayed && <button className="btn small primary" onClick={interact}>{t.tryPiece[action]}</button>}
      </div>}
      <HomePhotos key={`photos-${handle}`} handle={handle} shutter={shutter}/>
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
      {msg && (!plan || msg!==t.arrange.blocked) && <p className="dim" style={{ margin: 0 }}>{msg}</p>}
    </div>
  );
}
