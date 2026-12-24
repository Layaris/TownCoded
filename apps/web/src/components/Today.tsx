import { townNow } from '../townClock';
import { useEffect, useState, useRef } from 'react';
import { ITEMS, RULES, floorPrice, homeName, seasonAt, seasonTheme } from '@towncoded/shared';
import { api, type Activities, type SessionInfo } from '../api';
import { useLang } from '../i18n';
import { graphicsAssets } from '../three/graphics';
import { GameIcon } from './GameIcon';
import { SeasonPath } from './SeasonPath';
import './today.css';

export function Today({session, agent, go}: {
  session: SessionInfo; agent: SessionInfo['agents'][number]; go: (id:string)=>void;
}) {
  const {t,lang} = useLang();
  const key = 'tc_goal_' + agent.handle;
  const [custom, setCustom] = useState(() => {
    try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
  });
  const [acts, setActs] = useState<Activities | null>(null);
  const [ping, setPing] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const refreshRef = useRef<() => void>(() => {});
  const labels = t.progression;
  useEffect(() => {
    let live = true;
    let waiting = false;
    const refresh = () => {
      if (document.hidden || waiting) return;
      waiting = true;
      const began = performance.now();
      setPing(null);
      api.get<Activities>('/session/activities/'+agent.handle)
        .then(a => {
          if (live) {
            setActs(a);
            setPing(Math.round(performance.now() - began));
            setNow(townNow());
          }
        }).catch(() => { if (live) setPing(-1); })
        .finally(() => { waiting = false; });
    };
    refreshRef.current = refresh;
    refresh();
    const timer = setInterval(refresh, 180_000);
    const tick = setInterval(() => { if (!document.hidden) setNow(townNow()); }, 30000);
    document.addEventListener('visibilitychange',refresh);
    return () => {
      live = false;
      clearInterval(timer);
      clearInterval(tick);
      document.removeEventListener('visibilitychange',refresh);
    };
  }, [agent.handle]);
  const date = Date.parse(acts?.currentDay ?? '');
  const days = Array.from({length:14},(_,i) => {
    const at = date + (i-13)*86400000;
    const day = Number.isFinite(at) ? new Date(at).toISOString().slice(0,10) : '';
    return acts?.income?.find(d => d.day === day) ?? { day, earned:0, minutes:0, tasks:0 };
  });
  const week = days.slice(-7);
  const today = days[13]!;
  const earned = week.reduce((total, d) => total + d.earned,0);
  const maximum = Math.max(1,...week.map(d => d.earned));
  const plot = session.plot;
  const tier = (plot?.home ?? 0) + 1;
  const target = Number(custom) || ITEMS.find(i => i.slot === 'home' && i.tier === tier)?.price || floorPrice(tier-1);
  const build = !custom && plot?.build;
  const done = build ? build.done : agent.ki;
  const need = build ? build.need : target;
  const fish = acts?.fish && acts.fish.left > 0 && acts.fish.nextAt <= now;
  const harvest = acts?.garden?.readyAt != null && acts.garden.readyAt <= now;
  return <><section className="today-board">
    <div className="today-intro" style={{ backgroundImage: `linear-gradient(#10233900 45%, #102339e6), url(${graphicsAssets}/brand/oggi-${seasonTheme(seasonAt(now))}-v3.webp)` }}>
      <span>{t.vive.today} · {plot?.islandName ?? 'TownCoded'}</span>
      <h2>{agent.name}</h2>
      <div className="today-flex"><strong>{agent.ki.toLocaleString(lang)} Ki</strong>
        {plot && <a href={'/world/'+plot.island+'?focus='+agent.handle}>{t.vive.island} →</a>}</div>
    </div>
    <div className="today-body">
      <div className="today-flex"><b>{custom ? t.vive.savings : homeName(build ? build.tier : tier)[lang]}</b>
        <span>{done.toLocaleString(lang)} / {need.toLocaleString(lang)} {build?labels.points:'Ki'}</span></div>
      <progress value={Math.min(done,need)} max={need} aria-label={t.vive.progress} />
      {build && <small>{labels.bonus}</small>}
      {acts?.income && <details>
        <summary>{labels.earnings} · {labels.today} +{today.earned} Ki</summary>
        <p>{today.tasks} {labels.tasks} · {Math.floor(today.minutes)} {labels.minutes}</p>
        <div className="week-income">{week.map(d => <div key={d.day}>
          <b>{d.earned}</b><i style={{ height: 2 + d.earned / maximum * 44 }}/>
          <span>{d.day.slice(-2)}/{d.day.slice(5,7)}</span>
        </div>)}</div>
        <p>{labels.weekly} · {earned} Ki<br/>{labels.before} · {days.slice(0,7).reduce((n,d)=>n+d.earned,0)} Ki<br/>
          {labels.average} · {(earned/7).toLocaleString(lang,{maximumFractionDigits:1})} Ki</p>
        {!build && need > done && earned > 0 && <p>{labels.estimate} · {Math.ceil((need-done)*7/earned)}</p>}
      </details>}
      <details><summary>{t.vive.goal}</summary>
        <label>{t.vive.device}
          <input className="input" type="number" min={1} max={10000000} value={custom} onChange={e=>{
            const v=e.target.value;
            if (v && (!Number.isSafeInteger(+v)||+v<1||+v>10000000)) return;
            setCustom(v);
            try { localStorage.setItem(key,v); } catch { /* private browsing */ }
          }} /></label>
        <p>{t.vive.contribution} · {Math.floor(Math.max(0,agent.ki-RULES.taxMinBalance)*RULES.taxRate)} Ki</p>
      </details>
      <details>
        <summary>{labels.connection} · {ping == null ? labels.checking : ping < 0 ? labels.offline : `${ping} ms`}</summary>
        <p>{ping == null ? labels.checking : ping < 0 ? labels.offline : labels.online}</p>
        <button className="btn small" disabled={ping == null} onClick={() => refreshRef.current()}>{labels.retry}</button>
      </details>
      {agent.keys.map(k=>{
        const mins = k.signalAt ? Math.max(0,Math.floor((now-k.signalAt)/60000)) : null;
        const quiet = mins == null || mins >= RULES.pingFreshMinutes;
        return <details key={k.id}><summary>
          <i className={k.activeSince ? quiet?'quiet':'active':''}/>{k.label || k.model} · {mins == null ? t.vive.missing: t.vive.signal(mins)}
        </summary>
        <p>{k.signalAt ? new Date(k.signalAt).toLocaleString(lang) : '—'} · {k.activeSince ? (t.vive.start)+' '+new Date(k.activeSince).toLocaleTimeString(lang) : t.vive.idle} · Hook {k.hook || '—'}</p>
        <p>{mins == null ? labels.never : !k.activeSince ? labels.asleep : quiet ? labels.old : labels.active}</p>
        <a href="/connect">{t.vive.check} →</a></details>;
      })}
      <div className="today-actions">
        <button className="btn small" onClick={()=>go('play')}><GameIcon name="boost-fish"/>{fish ? t.vive.fishNow : t.vive.fish}</button>
        <button className="btn small" onClick={()=>go('play')}><GameIcon name="boost-garden"/>{harvest ? t.vive.harvest : t.vive.garden}</button>
        <button className="btn small" onClick={()=>go('home')}><GameIcon name="market"/>{t.vive.shop}</button>
      </div>
    </div>
  </section>
  <SeasonPath handle={agent.handle} view={acts?.path} onChange={() => refreshRef.current()} /></>;
}
