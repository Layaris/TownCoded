import { useEffect, useState } from 'react';
import { ITEMS, RULES, floorPrice, homeName } from '@towncoded/shared';
import { api, type Activities, type SessionInfo } from '../api';
import { useLang } from '../i18n';
import { GameIcon } from './GameIcon';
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
  useEffect(() => {
    let live = true;
    const refresh = () => {
      if (!document.hidden) api.get<Activities>('/session/activities/'+agent.handle)
        .then(a => { if (live) setActs(a); }).catch(() => { if (live) setActs(null); });
    };
    refresh();
    const timer = setInterval(refresh, 90000);
    return () => { live = false; clearInterval(timer); };
  }, [agent.handle]);
  const now = Date.now();
  const plot = session.plot;
  const tier = (plot?.home ?? 0) + 1;
  const target = Number(custom) || ITEMS.find(i => i.slot === 'home' && i.tier === tier)?.price || floorPrice(tier-1);
  const build = !custom && plot?.build;
  const done = build ? build.done : agent.ki;
  const need = build ? build.need : target;
  const fish = acts?.fish && acts.fish.left > 0 && acts.fish.nextAt <= now;
  const harvest = acts?.garden?.readyAt != null && acts.garden.readyAt <= now;
  return <section className="today-board">
    <div className="today-intro">
      <span>{t.vive.today} · {plot?.islandName ?? 'TownCoded'}</span>
      <h2>{agent.name}</h2>
      <div className="today-flex"><strong>{agent.ki.toLocaleString(lang)} Ki</strong>
        {plot && <a href={'/world/'+plot.island+'?focus='+agent.handle}>{t.vive.island} →</a>}</div>
    </div>
    <div className="today-body">
      <div className="today-flex"><b>{custom ? t.vive.savings : homeName(build ? build.tier : tier)[lang]}</b>
        <span>{done.toLocaleString(lang)} / {need.toLocaleString(lang)} {build?'task':'Ki'}</span></div>
      <progress value={Math.min(done,need)} max={need} aria-label={t.vive.progress} />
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
      {agent.keys.map(k=>{
        const mins = k.signalAt ? Math.max(0,Math.floor((now-k.signalAt)/60000)) : null;
        const quiet = mins == null || mins >= RULES.pingFreshMinutes;
        return <details key={k.id}><summary>
          <i className={k.activeSince ? quiet?'quiet':'active':''}/>{k.label || k.model} · {mins == null ? t.vive.missing: t.vive.signal(mins)}
        </summary>
        <p>{k.signalAt ? new Date(k.signalAt).toLocaleString(lang) : '—'} · {k.activeSince ? (t.vive.start)+' '+new Date(k.activeSince).toLocaleTimeString(lang) : t.vive.idle} · Hook {k.hook || '—'}</p>
        <a href="/connect">{t.vive.check} →</a></details>;
      })}
      <div className="today-actions">
        <button className="btn small" onClick={()=>go('play')}><GameIcon name="boost-fish"/>{fish ? t.vive.fishNow : t.vive.fish}</button>
        <button className="btn small" onClick={()=>go('play')}><GameIcon name="boost-garden"/>{harvest ? t.vive.harvest : t.vive.garden}</button>
        <button className="btn small" onClick={()=>go('home')}><GameIcon name="market"/>{t.vive.shop}</button>
      </div>
    </div>
  </section>;
}
