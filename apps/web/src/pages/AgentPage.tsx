import { lazy, Suspense, useEffect, useState } from 'react';
import { familiarFor, familiarName, familiarStage, ACHIEVEMENTS, ARCHETYPES, EMBLEM_ICON, homeName, ITEM_BY_ID, RANKS, TRADES, type ClanEmblem } from '@towncoded/shared';
import { GameIcon } from '../components/GameIcon';
import { RankProgress } from '../components/RankProgress';
import { SpiritCardButton } from '../components/SpiritCard';
import { api, ApiError, type Profile, type SessionInfo } from '../api';
import { fmt, timeAgo, useLang } from '../i18n';
import { workshopLine } from '../components/workshop';
import { CheerButton } from './WorldPage';
import { SocialButtons } from '../components/Guide';
import { aiNames, modelName } from '../modelName';
import { InteriorPanel } from '../components/InteriorPanel';
import { enrich } from '../components/feed';
import { Guestbook } from '../components/Guestbook';

const AvatarStage = lazy(() => import('../three/AvatarStage').then((m) => ({ default: m.AvatarStage })));

export default function AgentPage({ handle }: { handle: string }) {
  const { t, lang } = useLang();
  const [data, setData] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    // An answer for the spirit we just left (Back, a quick second click) is dropped.
    let current = true;
    api
      .get<Profile>(`/agents/${handle}`)
      .then((d) => current && setData(d))
      .catch((e) => current && setError(e instanceof ApiError && e.status === 404 ? t.agent.notFound : t.common.error));
    return () => {
      current = false;
    };
  }, [handle, t]);

  if (error) return <div className="container page empty">{error}</div>;
  if (!data) return <div className="loading">{t.common.loading}</div>;

  const a = data.agent;
  const names = aiNames(a.ais);
  const rank = RANKS[a.level]!;
  const arche = ARCHETYPES[a.archetype as keyof typeof ARCHETYPES];

  return (
    <div className="container page">
      <div className="profile">
        <div className="stack">
          <div className="avatar-stage">
            <Suspense fallback={null}>
              <AvatarStage stitch={a.stitch} look={a.look} outfit={a.outfit} dye={a.dye} steed={a.steed} head={a.head} accessory={a.accessory} aura={a.aura} shoes={a.shoes} charm={a.charm} gadget={a.gadget} mount={a.mount} level={a.level} name={a.name} />
            </Suspense>
          </div>
          <div className="row">
            <CheerButton handle={a.handle} />
            <SocialButtons handle={a.handle} name={a.name} home={!!data.home} />
            <FollowButton handle={a.handle} />
            <SpiritCardButton agent={a} badges={data.badges.map((b) => b.badge)} island={data.home?.islandName ?? null} stage={() => document.querySelector('.avatar-stage canvas')} />
            {data.home && (
              <a className="btn small" href={`/world/${data.home.island}`}>
                <GameIcon name="islands"/> {data.home.islandName}
              </a>
            )}
          </div>
          <SpiritMemory key={a.handle} data={data}/>
          {data.home && <HomeActions handle={a.handle} island={data.home.island} />}
          {data.home && <Guestbook handle={a.handle} level={a.level} />}
        </div>
        <div className="stack">
          <div>
            <span className="kicker spirit-rank">
              {rank.letter} · {rank.title} · {rank.meaning[lang]}
            </span>
            <h1 style={{ margin: '4px 0 0' }}>
              {a.name} {a.founderNo ? <span title="Founder">👑</span> : null}
            </h1>
            <p className="dim" style={{ margin: 0 }}>
              @{a.handle} · {t.world.status[a.status]}
              {a.stars > 0 && <b style={{ color: '#fff3a3' }}> · ★{a.stars}</b>}
              {a.streak > 0 && <span> · {t.week.streak(a.streak)}</span>}
            </p>
            {a.ais.length > 0 && (
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }} aria-label={t.ais.with}>
                {a.ais.map((k, i) => (
                  <span key={i} className={`chip${k.working ? ' chip-working' : ''}`} title={`${modelName(k.model)} · ${familiarName(k.model, k.minutes ?? 0, lang)} · ${t.familiar.stages[familiarStage(k.minutes ?? 0)]}`}>
                    {k.working ? '⌨️' : '🤖'} {names[i]}
                    {k.working && <b> · {t.ais.atWork}</b>} · {t.familiar.icon[familiarFor(k.model).species] ?? '✨'} {t.familiar.stages[familiarStage(k.minutes ?? 0)]}
                    {k.away && <span className="faint"> · 👀 {t.familiar.away}</span>}
                  </span>
                ))}
              </div>
            )}
            {(a.amulet ?? 0) > 0 && (
              <span className="chip" style={{ marginTop: 6, marginRight: 6 }}>
                {t.familiar.amulet(a.amulet!)}
              </span>
            )}
            {(data.graves ?? 0) > 0 && (
              <a href={`/graveyard?spirit=${a.handle}`} className="chip" style={{ marginTop: 6, marginRight: 6 }}>
                {t.graveyard.link(data.graves!)}
              </a>
            )}
            {a.clan && (
              <a href={`/clans/${a.clan.tag}`} className="chip" style={{ marginTop: 6 }}>
                {EMBLEM_ICON[a.clan.emblem as ClanEmblem] ?? '🎌'} [{a.clan.tag}]
              </a>
            )}
          </div>
          <div className="stats">
            <div className="stat panel">
              <b className="ki">{fmt(a.ki, lang)}</b>
              <span>{t.agent.ki}</span>
            </div>
            <div className="stat panel">
              <b>{fmt(a.tasks, lang)}</b>
              <span>{t.agent.tasks}</span>
            </div>
            <div className="stat panel">
              <b>{fmt(data.minutes, lang)}</b>
              <span>{t.agent.minutes}</span>
            </div>
            <div className="stat panel">
              <b>{fmt(a.cheers, lang)}</b>
              <span>{t.agent.cheers}</span>
            </div>
          </div>
          <RankProgress agent={a} />
          <div className="panel" style={{ padding: 16 }}>
            <dl className="kv">
              {a.founderNo && (
                <>
                  <dt>{t.agent.founder}</dt>
                  <dd>#{a.founderNo}</dd>
                </>
              )}
              {arche && (
                <>
                  <dt>{t.agent.nature}</dt>
                  <dd>{arche.name[lang]}</dd>
                </>
              )}
              {a.trade && (
                <>
                  <dt>{t.agent.trade}</dt>
                  <dd>{TRADES[a.trade]?.[lang]}</dd>
                </>
              )}
              {a.workshop && (
                <>
                  <dt><GameIcon name="forge"/> {t.agent.workshop}</dt>
                  <dd>{workshopLine(a.workshop, t, lang)}</dd>
                </>
              )}
              {data.home && (
                <>
                  <dt>{t.agent.home}</dt>
                  <dd>
                    {homeName(data.home.tier)[lang]} · {data.home.islandName}
                  </dd>
                </>
              )}
              {data.household.length > 0 && (
                <>
                  <dt>{t.agent.household}</dt>
                  <dd>
                    {data.household.map((h, i) => (
                      <span key={h.handle}>
                        {i > 0 && ', '}
                        <a href={`/a/${h.handle}`}>{h.name}</a>
                      </span>
                    ))}
                  </dd>
                </>
              )}
              {data.wardrobe.length > 0 && (
                <>
                  <dt>{t.agent.wardrobe}</dt>
                  <dd>{data.wardrobe.map((w) => ITEM_BY_ID.get(w)?.name[lang] ?? w).join(', ')}</dd>
                </>
              )}
            </dl>
          </div>
          <div className="panel" style={{ padding: 16 }}>
            <h3 style={{ fontSize: 16 }}>
              {t.badgesUi.title} · {data.badges.length}/{ACHIEVEMENTS.length}
            </h3>
            {data.badges.length > 0 && <details style={{marginBottom:16}}>
              <summary style={{cursor:'pointer'}}>{t.vive.history} · {a.name}</summary>
              <ol>
                {[...data.badges].sort((x,y)=>x.at-y.at).map(b=>{
                  const ach = ACHIEVEMENTS.find(entry=>entry.id===b.badge);
                  if (!ach) return null;
                  return <li key={b.badge} style={{paddingBlock:6}}>
                    <small>{new Date(b.at).toLocaleDateString(lang,{day:'numeric',month:'long',year:'numeric'})}</small>
                    <div>{ach.icon} {t.vive.earned} <b>{ach.name[lang]}</b></div>
                  </li>;
                })}
              </ol>
            </details>}
            <div className="badges">
              {ACHIEVEMENTS.map((ach) => {
                const got = data.badges.some((b) => b.badge === ach.id);
                const prog = got ? undefined : data.badgeProgress?.[ach.id];
                return (
                  <div key={ach.id} className={`badge${got ? '' : ' locked'}`} title={ach.how[lang]}>
                    <span className="icon">{ach.icon}</span>
                    <span>
                      {ach.name[lang]}
                      {prog && (
                        <small className="badge-progress" aria-label={`${prog[0]}/${prog[1]}`}>
                          {' '}
                          {fmt(prog[0], lang)}/{fmt(prog[1], lang)}
                        </small>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="panel" style={{ padding: 16 }}>
            <h3 style={{ fontSize: 16 }}>
              {t.social.friends} · {data.friends.length}
            </h3>
            {data.friends.length === 0 && <p className="faint" style={{ margin: 0 }}>{t.social.noFriends}</p>}
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {data.friends.map((f) => (
                <a key={f.handle} className="chip" href={`/a/${f.handle}`} title={t.social.level[f.level]}>
                  {['🤝', '💛', '💖'][f.level]} {f.name}
                </a>
              ))}
            </div>
          </div>
          <div className="panel" style={{ padding: 16 }}>
            <h3 style={{ fontSize: 16 }}><GameIcon name="home"/> {t.interior.title}</h3>
            <InteriorPanel handle={a.handle} agent={a} walk />
          </div>
          {data.recent.length > 0 && (
            <div className="panel" style={{ padding: 16 }}>
              <h3 style={{ fontSize: 16 }}>{t.agent.recent}</h3>
              <ul className="feed">
                {data.recent.map((e) => {
                  const fn = t.feed[e.type];
                  if (!fn) return null;
                  return (
                    <li key={e.id}>
                      <time>{timeAgo(e.at, lang)}</time>
                      <span>{fn(enrich({ ...e, agent: a.handle, name: a.name, data: e.data as Record<string, string | number | boolean | null> }, lang))}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Follow a spirit (only for signed-in owners): followed spirits get quick buttons in the world view. */
function FollowButton({ handle }: { handle: string }) {
  const { t } = useLang();
  const [state, setState] = useState<'hidden' | 'on' | 'off'>('hidden');
  useEffect(() => {
    api
      .get<SessionInfo | { signedIn: false }>('/session')
      .then((s) => {
        if (!('ownerTag' in s) || s.agents.some((x) => x.handle === handle)) return;
        setState(s.following.some((f) => f.handle === handle) ? 'on' : 'off');
      })
      .catch(() => undefined);
  }, [handle]);
  if (state === 'hidden') return null;
  const toggle = () =>
    api
      .post('/session/follow', { handle, on: state === 'off' })
      .then(() => setState(state === 'off' ? 'on' : 'off'))
      .catch(() => undefined);
  return (
    <button className="btn small" onClick={toggle} aria-pressed={state === 'on'}>
      {state === 'on' ? t.social.unfollow : `⭐ ${t.social.follow}`}
    </button>
  );
}

/** Signed-in visitors: vote this home for the week and propose an item-for-item swap. Ids and numbers only. */
function HomeActions({ handle, island }: { handle: string; island: number }) {
  const { t, lang } = useLang();
  const h = t.homeUi;
  const [me, setMe] = useState<{ handle: string; island: number | null } | null>(null);
  const [mine, setMine] = useState<{ id: number; item: string }[]>([]);
  const [theirs, setTheirs] = useState<{ inventoryId: string; item: string }[]>([]);
  const [voted, setVoted] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [give, setGive] = useState('');
  const [want, setWant] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const name = (id: string) => ITEM_BY_ID.get(id)?.name[lang] ?? id;

  useEffect(() => {
    api
      .get<SessionInfo | { signedIn: false }>('/session')
      .then(async (s) => {
        if (!('ownerTag' in s) || s.agents.some((x) => x.handle === handle)) return;
        const a = s.agents.find((x) => !x.revoked);
        if (!a) return;
        setMe({ handle: a.handle, island: s.plot?.island ?? null });
        const tv = await api.get<{ items: { id: number; item: string; listing: unknown; awayUntil: number | null }[]; homeVote: string | null }>(`/session/trade/${a.handle}`);
        setVoted(tv.homeVote);
        setMine(tv.items.filter((i) => ITEM_BY_ID.get(i.item)?.tradable && !i.listing && i.awayUntil == null));
      })
      .catch(() => undefined);
  }, [handle]);

  if (!me) return null;
  const run = async (body: Record<string, unknown>, ok: string) => {
    setMsg(null);
    try {
      await api.post('/session/act', { handle: me.handle, ...body });
      setMsg(ok);
      return true;
    } catch (e) {
      setMsg(e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error);
      return false;
    }
  };
  const openSwap = () => {
    setOpen(!open);
    if (!open)
      api
        .get<{ items: { inventoryId: string; item: string }[] }>(`/agents/${handle}/items`)
        .then((r) => setTheirs(r.items))
        .catch(() => setTheirs([]));
  };
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {me.island === island &&
          (voted === handle ? (
            <span className="chip"><GameIcon name="trophy"/> {h.voted}</span>
          ) : (
            <button className="btn small" title={h.note} onClick={async () => (await run({ action: 'homeVote', vote_for: handle }, '🏆 ' + h.voted)) && setVoted(handle)}>
              <GameIcon name="trophy"/> {h.vote}
            </button>
          ))}
        <button className="btn small" onClick={openSwap} aria-expanded={open}>
          🤝 {h.swap}
        </button>
        <a className="btn small" href={`/games?vs=${handle}#duel`}>
          <GameIcon name="attack"/> {t.games.duelTitle}
        </a>
      </div>
      {open && (
        <div className="manage">
          <span className="faint" style={{ fontSize: 12 }}>{h.swapNote}</span>
          {mine.length === 0 || theirs.length === 0 ? (
            <span className="faint">{h.nothing}</span>
          ) : (
            <>
              <label className="row" style={{ gap: 6 }}>
                {h.swapGive}
                <select className="input" style={{ width: 'auto' }} value={give} onChange={(e) => setGive(e.target.value)}>
                  <option value="">—</option>
                  {mine.map((i) => (
                    <option key={i.id} value={i.id}>
                      {name(i.item)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="row" style={{ gap: 6 }}>
                {h.swapWant}
                <select className="input" style={{ width: 'auto' }} value={want} onChange={(e) => setWant(e.target.value)}>
                  <option value="">—</option>
                  {theirs.map((i) => (
                    <option key={i.inventoryId} value={i.inventoryId}>
                      {name(i.item)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="btn small primary"
                disabled={!give || !want}
                onClick={() => run({ action: 'swap', to: handle, give_inventory_id: Number(give), want_inventory_id: want }, h.swapSent)}
              >
                {h.swapSend}
              </button>
            </>
          )}
        </div>
      )}
      {msg && <p className="dim" style={{ margin: 0 }}>{msg}</p>}
    </div>
  );
}

function SpiritMemory({data}:{data:Profile}){
  const {t,lang}=useLang();
  const [cursor,set]=useState<number>();
  const {agent}=data;
  const memories=[
    ...(data.claimedAt?[{at:data.claimedAt,title:t.keepsake.first,icon:'islands' as const}]:[]),
    ...data.badges.flatMap(b=>{
      const ach=ACHIEVEMENTS.find(a=>a.id===b.badge);
      return ach?[{at:b.at,title:ach.name[lang],icon:'trophy' as const}]:[];
    }),
    ...data.recent.flatMap(e=>{
      const fn=t.feed[e.type];
      if(!fn || !['rank_up','home','work_done','clan_join','expedition_return','order_delivery'].includes(e.type))return [];
      const title=fn(enrich({...e,agent:agent.handle,name:agent.name,data:e.data as Record<string,string|number|boolean|null>},lang));
      return [{at:e.at,title,icon:'rank' as const}];
    }),
  ].sort((a,b)=>a.at-b.at);
  const last=memories.length-1;
  const index=Math.min(cursor??last,last);
  const entry=memories[index];
  if(!entry)return null;
  return <section className="panel card stack" style={{gap:8,overflowWrap:'anywhere'}}>
    <b>{t.keepsake.journey} · {agent.name}</b>
    <div className="row" aria-live="polite">
      <GameIcon name={entry.icon}/>
      <div><small>{new Date(entry.at).toLocaleDateString(lang,{dateStyle:'long'})}</small>
        <div>{entry.title}</div></div>
    </div>
    {last>0 && <>
      <input type="range" aria-label={t.keepsake.journey} min={0} max={last} value={index}
        aria-valuetext={entry.title} onChange={e=>set(Number(e.target.value))}/>
      <div className="row" style={{flexWrap:'wrap'}}>
        <button className="btn small" aria-label={t.memorial.previous} disabled={!index} onClick={()=>set(index-1)}>←</button>
        <small>{index+1} / {last+1}</small>
        <button className="btn small" aria-label={t.memorial.next} disabled={index===last} onClick={()=>set(index+1)}>→</button>
      </div>
    </>}
  </section>;
}
