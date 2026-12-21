import { useEffect, useRef, useState } from 'react';
import { dragonStage, dragonSteps, ITEM_BY_ID, RULES, WORKSHOP_NAMES, ruinBlock, type DuskView } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import './night-archipelago.css';

function SkyChart({ handle, goals }: { handle: string; goals: number[] }) {
  const { t } = useLang();
  const seed = Array.from(handle).reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 17);
  const points = goals.map((n, i) => {
    const a = i * 2.4 + seed % 6;
    const r = 32 + (seed >>> (i * 5)) % 18;
    return { x: 150 + 2.25 * r * Math.cos(a), y: 70 + r * Math.sin(a), n };
  });
  return <>
    <svg viewBox="0 0 300 140" aria-hidden="true">
      {Array.from({length:52}, (_,i) => <circle key={i} cx={(i*113+seed)%300} cy={(i*i*19+seed)%140} r=".8" fill="#b0cbd9"/>)}
      <polyline points={points.map(p => p.x + ',' + p.y).join(' ')} stroke="#cce6ef" fill="none" strokeDasharray="3 3"/>
      {points.map(({ x, y, n },i) => <g key={i} transform={'translate('+x+' '+y+')'}>
        <circle r={5 + Math.min(10, Math.log2(1+n))} fill="#ffd37844"/>
        <path fill={n ? '#ffd884' : '#7a99af'} d="M0 -8L2 -2L8 0L2 2L0 8L-2 2L-8 0L-2 -2Z"/>
        <text x="10" y="6" fill="white" fontSize="11">{i+1}</text>
      </g>)}
    </svg>
    <p>{t.dusk.stars}</p>
    <ol>{goals.map((n,i) => <li key={i}>{t.dusk.goals[i]} · {n}</li>)}</ol>
  </>;
}

export default function NightArchipelago({handle,onChange}:{handle:string;onChange:()=>void}) {
  const {lang,t} = useLang(), s = t.dusk;
  const [tab, select] = useState(0);
  const [data, set] = useState<DuskView>();
  const [busy, wait] = useState(false);
  const [error, report] = useState('');
  const pending = useRef(false);
  const [path, walk] = useState<number[]>([]);
  const [pair, choose] = useState<string[]>([]);
  const [pet, pick] = useState<number>();
  const [route, travel] = useState(0);
  const [clock, tick] = useState(Date.now());
  const [offset, sync] = useState(0);
  async function act(step:string, args:Record<string,unknown>={}) {
    if (pending.current) return;
    pending.current = true;
    wait(true);
    report('');
    try {
      const result = await api.post<DuskView>('/session/act', { action:'dusk', handle, step, ...args });
      set(result);
      if (['return','buy','fuse','split','send'].includes(step)) onChange();
      sync(result.now - Date.now());
      tick(Date.now());
      if (step === 'view' || step === 'explore') walk([]);
      if (step === 'fuse' || step === 'split') choose([]);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : '';
      report(code === 'insufficient_ki' ? s.funds : code === 'storage_full' ? s.full : s.error);
    } finally { pending.current = false; wait(false); }
  }
  useEffect(() => { void act('view'); }, [handle]);
  const trip = data?.state.trip;
  useEffect(() => {
    if (!trip || tab !== 4) return;
    tick(Date.now());
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [trip,tab]);
  const hours = data?.hours ?? 0, stage = dragonStage(hours);
  const item = (id:string) => ITEM_BY_ID.get(id)?.name[lang] ?? id;
  const state = data?.state, story = state?.story;
  const free = data?.pets.filter(k=>!k.busy) ?? [];
  const chosen = free.find(k=>k.id===pet) ?? free[0];
  const ready = trip && clock + offset >= trip.until;
  return <section className="night-arch">
    <nav>{s.tabs.map((label,i) => <button key={i} aria-pressed={tab===i} onClick={()=>select(i)}>{label}</button>)}</nav>
    <div className="night-head"><strong>{s.tabs[tab]}</strong>
      <button disabled={busy} onClick={()=>act('view')}>{busy?t.common.loading:s.update}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {data && state && <fieldset disabled={busy}>
      {tab===0 && <>
        <svg viewBox="0 0 300 122" aria-hidden="true">
          <circle cx="229" cy="40" r="30" fill="#ffe4ae"/>
          <path fill="#254d61" d="M0 95L59 62L130 100L183 80L221 97L300 65V122H0Z"/>
          <g transform={'translate(150 59) scale(' + (.48+stage*.093) + ')'}>
            <path d="M-137 17Q-62 -77 -20 -5T84 -13" fill="none" stroke="#78cdba" strokeWidth="15" strokeLinecap="round"/>
            <path d="M-137 17Q-62 -77 -20 -5T84 -13" fill="none" stroke="#ffdb95" strokeWidth="12" strokeDasharray="2 9"/>
            <path d="M78 -14L62 -48L92 -34L117 -44L109 -19L137 -9L130 3L89 -1Z" fill="#9ae5c8"/>
            <circle cx="104" cy="-16" r="4" fill="#183140"/>
          </g>
        </svg>
        <b>{data.island} · {s.stage} {stage}/5</b>
        <p>{s.dragon}</p><p>{s.hours} · {hours}</p>
        {stage<5 && <><progress max={dragonSteps[stage]} value={hours}/><small>{s.next} · {dragonSteps[stage]} h</small></>}
      </>}
      {tab===1 && <>
        <p>{data.trace.length ? s.echo : s.demo}</p>
        <svg viewBox="0 0 300 88" aria-label={s.print}>
          <path fill="#397268" d="M8 54Q130 18 292 53L223 77L64 84Z"/>
          {(data.trace.length ? data.trace : [1,3,2]).map((tier,i,all) =>
            <g key={i} transform={'translate('+(150+(i-(all.length-1)/2)*80)+' 58)'}>
              <path fill="#c7966b" d="M-20 0V-18H-12V-9H-4V-23H20V0Z"/>
              {Array.from({length:tier+1},(_,j)=><path key={j} transform={'translate(0 '+(-17-7*j)+')'} fill="#537487" stroke="#b4d6ce" d="M-27 2L-11 -7H12L25 2H7L4 -1L-2 2Z"/>)}
            </g>)}
        </svg>
        {state.explored===data.day ? <p>{s.done}</p> : <>
          <p>{s.ruins}</p>
          <div className="ruin-grid">{Array.from({length:9},(_,id)=>{
            const row = Math.floor(id/3), col = id%3, blocked = ruinBlock(data.seed,row)===col;
            return <button key={id} aria-label={blocked?s.lost:String(id+1)} aria-pressed={path[row]===col}
              disabled={blocked || row!==path.length || (row>0 && Math.abs(col-path[row-1]!)>1)}
              onClick={()=>walk([...path,col])}><svg aria-hidden="true" viewBox="0 0 80 44">
                <path d="M2 22L40 8L78 22V29L40 43L2 29Z" fill="#74564c"/>
                <path d="M2 22L40 8L78 22L40 36Z" fill={path[row]===col?'#ffc56e':'#8fa775'}/>
                {blocked ? <path d="M14 26L26 12L31 20L41 4L54 19L60 14L69 25L42 32Z" fill="#555675" stroke="#c1bfc1"/> :
                  path[row]===col ? <path d="M40 4L49 15L40 26L31 15Z" fill="#b44133" stroke="#fff1b5"/> :
                  <path d="M25 22V12H35V18H44V9H54V22Z M20 8L32 2H53L60 8H37L31 5L29 8Z" fill="#ffdf9a"/>}
              </svg>{blocked?'▲':path[row]===col?'◆':id+1}</button>;
          })}</div>
          <button onClick={()=>walk([])}>{s.reset}</button>
          <button disabled={path.length!==3} onClick={()=>act('explore',{day:data.day,path})}>{s.dig}</button>
        </>}
        <p>{s.album} · {state.finds?.length ?? 0}/9</p>
        <div>{state.finds?.map(id=><span className="relic" key={id}>✧ {s.relics[id]}</span>)}</div>
      </>}
      {tab===2 && <>
        <p>{s.mix}</p>
        {data.active && <p>{s.active} · {item(data.active)} {state.second && ' + '+item(state.second)}</p>}
        {data.auras.length<2 && <p>{s.need}</p>}
        <div>{data.auras.map(id=><button key={id} aria-pressed={pair.includes(id)}
          onClick={()=>choose(pair.includes(id)?pair.filter(v=>v!==id):[...pair.slice(-1),id])}>
          <span style={{color:ITEM_BY_ID.get(id)?.color}}>● </span>{item(id)}</button>)}</div>
        <button disabled={pair.length!==2} onClick={()=>act('fuse',{first:pair[0],second:pair[1]})}>{s.apply}</button>
        {state.second && <button onClick={()=>act('split')}>{s.split}</button>}
      </>}
      {tab===3 && <SkyChart handle={handle} goals={data.milestones}/>}
      {tab===4 && <>
        <p>{s.pet}</p>
        {trip ? <>
          <p>{trip.model} · {s.routes[trip.route]} · {s.back} {new Date(trip.until).toLocaleString(lang)}</p>
          <button disabled={!ready} onClick={()=>act('return',{until:trip.until})}>{s.collect}</button>
        </> : !data.canSend ? <p>{s.tomorrow}</p> : !chosen ? <p>{s.empty}</p> : <>
          {free.map(k=><button key={k.id} aria-pressed={chosen.id===k.id} onClick={()=>pick(k.id)}>{k.label || k.model} · {k.model}</button>)}
          <div>{s.routes.map((label,i)=><button key={i} aria-pressed={route===i} onClick={()=>travel(i)}>{label} · {RULES.dusk.tripMinutes[i]} min</button>)}</div>
          <button onClick={()=>act('send',{pet:chosen.id,index:route})}>{s.send}</button>
        </>}
        {story && <p>{s.routes[story.route]} · {story.model} {s.stories[story.tale]} +{RULES.dusk.tripPieces} {WORKSHOP_NAMES[story.material]?.[lang] ?? story.material}</p>}
      </>}
      {tab===5 && <>
        <p>{s.night}</p><strong>{data.balance} Ki</strong>
        {!data.open ? <p>{s.closed}</p> : state.bought!=null ? <p>{s.sold} {item(data.stalls[state.bought]!.item!)}</p> :
          data.stalls.map((offer,i)=><div className="stall" key={i}>
            <b>{s.stall} {i+1} · {offer.item?item(offer.item):'?'}</b>
            {offer.item ? <button disabled={data.balance<offer.price} onClick={()=>act('buy',{index:i,night:state.night,item:offer.item,price:offer.price})}>
              {s.confirm} {offer.price} Ki</button> :
              <div>{RULES.dusk.discounts.map((discount,j)=><button key={discount} onClick={()=>act('haggle',{index:i,night:state.night,discount})}>
                −{discount}% · {s.chance} {RULES.dusk.chances[j]}%</button>)}</div>}
          </div>)}
      </>}
    </fieldset>}
  </section>;
}
