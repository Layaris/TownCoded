import { treeGrowth } from '../three/treeGrowth';
import { TRADES } from '@towncoded/shared';
import { useState } from 'react';
import type { WorldSnapshot } from '@towncoded/shared';
import { useLang } from '../i18n';
import { GameIcon } from './GameIcon';
import { seeded } from '../three/voxel';
import { islandReach } from '../three/layout';

export type PlotMark = {own:boolean; followed:boolean; name:string; number:number; at:{x:number;z:number}};

// Snapshot the occupied lots for a match. Arrivals and departures cannot change a clue mid-round.
export function useHunt() {
  const [match,set] = useState<{
    homes:PlotMark[]; route:PlotMark[]; index:number; first?:number; versus:boolean; start:number;
    misses:number; end?:number; best?:number; key:string; waiting?:boolean;
  }>();
  const start = (homes:PlotMark[], world:WorldSnapshot, versus:boolean) => {
    if (homes.length<2) return;
    const key = 'tc_hunt_'+world.island.id;
    const seed = key+'-'+Math.floor(world.now/86400000)+'-'+homes.map(h=>h.number).join('-');
    const random = seeded(seed);
    const route = [...homes].sort((a,b)=>a.number-b.number);
    for (let i=route.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1));
      [route[i],route[j]]=[route[j]!,route[i]!];
    }
    set({homes,route:route.slice(0,3),index:0,start:performance.now(),misses:0,versus,key});
  };
  const guess = (id:number) => {
    if (!match || match.end != null || match.waiting) return;
    if (id!==match.route[match.index]?.number) return set({...match,misses:match.misses+1});
    if (match.index+1<match.route.length) return set({...match,index:match.index+1});
    const time = Math.max(1,Math.round((performance.now()-match.start)/100)+match.misses*30);
    if (match.versus && match.first==null) {
      set({...match,index:0,first:time,waiting:true,misses:0});
      return;
    }
    let best=time;
    try {
      const key=match.key+'_'+match.route.map(h=>h.number).join('_');
      const prev=JSON.parse(localStorage.getItem(match.key)??'null');
      if(prev?.key===key && Number.isFinite(prev.time)) best=Math.min(time,prev.time);
      if(!match.versus) localStorage.setItem(match.key,JSON.stringify({key,time:best}));
    } catch { /* Play without a saved score. */ }
    set({...match,end:time,best});
  };
  return {match,start,guess,stop:()=>set(undefined),next:()=>match && set({...match,waiting:false,start:performance.now()})};
}

export function AtlasGames({homes,world,hunt}: {homes:PlotMark[];world:WorldSnapshot;hunt:ReturnType<typeof useHunt>}) {
  const {t,lang}=useLang();
  const w=t.atlas;
  const [open,toggle]=useState(false);
  const residentTags = new Set(world.plots.map(plot=>plot.ownerTag));
  const tree = treeGrowth(world.island.completed,world.agents.filter(a=>{
    if(!a.ownerTag || a.status==='visitor' || !residentTags.has(a.ownerTag)) return false;
    residentTags.delete(a.ownerTag);
    return true;
  }));
  const m=hunt.match;
  const target=m?.route[m.index];
  const fmt=(n:number)=>(n/10).toLocaleString(lang,{minimumFractionDigits:1})+' s';
  const dates=[
    [world.tax.nextAt,w.tax],[world.season.endsAt,w.season],
    [world.raid?.defeatedAt?null:world.raid?.endsAt,w.raid],[world.island.event?.endsAt,w.event],[world.festival?.endsAt,w.festival],
  ] as const;
  if(!m||!target) return <div className="atlas-start">
    <button className="btn small" disabled={homes.length<2} onClick={()=>hunt.start(homes,world,false)}><GameIcon name="crate"/> {w.hunt}</button>
    <button className="btn small" disabled={homes.length<2} onClick={()=>hunt.start(homes,world,true)}>{w.duo}</button>
    <button className="btn small" aria-expanded={open} onClick={()=>toggle(!open)}>{w.calendar}</button>
    {open && <section className="atlas-note">
      <b>{Intl.DateTimeFormat().resolvedOptions().timeZone}</b>
      {dates.filter(([at])=>at&&at>world.now).sort((a,b)=>a[0]!-b[0]!).map(([at,label])=>
        <div key={label}>{label} · {new Date(at!).toLocaleString(lang,{dateStyle:'medium',timeStyle:'short'})}</div>)}
      <hr/>
      <b style={{color:tree.color}}>{w.tree} · {tree.level}/10</b>
      <div>{TRADES[tree.trade]?.[lang]}</div>
      <small>{w.treeHint}</small>
    </section>}
  </div>;
  const coord=(v:number)=>Math.round(v*100/islandReach(world.island.rings??0));
  const x=coord(target.at.x),z=coord(target.at.z);
  return <section className="atlas-note" aria-live="polite">
    <div className="row" style={{justifyContent:'space-between'}}>
      <b>{m.versus?w.duo:w.hunt} · {m.index+1}/{m.route.length}</b>
      <button className="btn small" onClick={hunt.stop}>{t.vive.exit}</button>
    </div>
    {m.end!=null ? <>
      <b><GameIcon name="trophy"/> {w.found}</b>
      {m.first!=null ? <div>1 · {fmt(m.first)} / 2 · {fmt(m.end)} — {m.first===m.end?w.tie:w.win+(m.first<m.end?' 1':' 2')}</div>
        : <div>{fmt(m.end)} · {w.best} {fmt(m.best!)}</div>}
    </> : m.waiting ? <button className="btn small primary" onClick={hunt.next}>{w.pass}</button> : <>
      <div>{w.seek} <b>{target.name}</b></div>
      <div>{x<0?w.west:w.east} {Math.abs(x)}% · {z<0?w.north:w.south} {Math.abs(z)}%</div>
      <small>{w.tip} · +{m.misses*3} s</small>
    </>}
  </section>;
}
