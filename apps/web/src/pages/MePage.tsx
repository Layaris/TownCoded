import { Today } from '../components/Today';
import { GameIcon } from '../components/GameIcon';
import { askConfirm } from '../components/ConfirmHost';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { homeName, RANKS, RULES, checkName, type Look } from '@towncoded/shared';
import { api, ApiError, type ClanDetail, type ClientConfig, type SessionInfo } from '../api';
import { duration, fmt, useLang } from '../i18n';
import { navigate } from '../router';
import { resetSessionProbe } from '../signedIn';
import { LookPickers } from './ClaimPage';
const AvatarStage = lazy(() => import('../three/AvatarStage').then((m) => ({ default: m.AvatarStage })));
import { DailyGift } from '../components/DailyGift';
import { RankProgress } from '../components/RankProgress';
import { Inbox } from '../components/Inbox';
import { StatsPanel } from '../components/StatsPanel';
import { ShopPanel } from '../components/ShopPanel';
import { PlotPanel } from '../components/PlotPanel';
import { StarterPanel } from '../components/StarterPanel';
import { AwaySummary } from '../components/AwaySummary';
import { AiKeys } from '../components/AiKeys';
import { ActivitiesPanel } from '../components/ActivitiesPanel';
import { InteriorPanel } from '../components/InteriorPanel';
import { ForgePanel } from '../components/ForgePanel';
import { TipCard, placeHref, useGuide } from '../components/Guide';
import { DailyMissions, scrollWhenReady } from '../components/DailyMissions';
import { AdminConsole } from '../components/AdminConsole';

export default function MePage() {
  const { t, lang } = useLang();
  const [session, setSession] = useState<SessionInfo | null | undefined>(undefined);
  const tools = useGuide(!!session);
  const [cfg, setCfg] = useState<ClientConfig | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);

  const load = () =>
    api
      .get<SessionInfo & { signedIn?: false }>('/session')
      .then((s) => setSession(s.signedIn === false ? null : s))
      .catch(() => setSession(null));

  useEffect(() => {
    void load();
    // Keep the "working now" status fresh while the page is open.
    const refresh = setInterval(() => document.visibilityState === 'visible' && void load(), 30_000);
    api.get<ClientConfig>('/config').then(setCfg).catch(() => setCfg(null));
    // A fresh GitHub account shows its recovery code once, in the URL fragment.
    const m = /#recovery=([A-Z0-9-]+)/.exec(location.hash);
    if (m) {
      setRecovery(decodeURIComponent(m[1]!));
      history.replaceState(null, '', location.pathname);
    }
    return () => clearInterval(refresh);
  }, []);

  if (session === undefined) return <div className="loading">{t.common.loading}</div>;

  if (!session) {
    const signIn = async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      try {
        await api.post('/session/recover', { code });
        resetSessionProbe();
        // Coming from a claim link: go back there so the new spirit joins this household.
        const back = new URLSearchParams(location.search).get('back');
        if (back && /^\/claim\/[A-Za-z0-9_-]+$/.test(back)) {
          navigate(back);
          return;
        }
        await load();
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t.common.error);
      }
    };
    return (
      <div className="container page" style={{ maxWidth: 560 }}>
        <div className="page-head">
          <h1>{t.me.signin}</h1>
        </div>
        <form className="panel card stack" onSubmit={signIn}>
          <label className="field">
            {t.me.recover}
            <input className="input mono" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCDE-FGHJK-MNPQR-STUVW" autoComplete="off" />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn primary" type="submit" disabled={code.length < 20}>
            {t.me.recoverBtn}
          </button>
          {cfg?.github && (
            <a className="btn" href="/auth/github?back=/me">
              {t.me.github}
            </a>
          )}
          <p className="dim" style={{ margin: 0 }}>
            {t.me.none}
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className="container page me-page">
      <div className="page-head">
        <h1>{t.me.title}</h1>
        <div className="row">
          {session.github && <span className="chip">GitHub · {session.github}</span>}
          <button
            className="btn small"
            onClick={async () => {
              await api.post('/session/logout');
              resetSessionProbe();
              setSession(null);
            }}
          >
            {t.me.logout}
          </button>
        </div>
      </div>
      {recovery && (
        <div className="panel card stack" style={{ marginBottom: 16 }}>
          <h3 style={{ margin: 0 }}>{t.claim.recovery}</h3>
          <div className="recovery-code">{recovery}</div>
          <p className="dim" style={{ margin: 0 }}>
            {t.claim.recoveryNote}
          </p>
        </div>
      )}
      {!recovery && (
        <p className="faint" style={{ margin: '0 0 16px', fontSize: 13 }}>
          <GameIcon name="key"/> {t.recoveryNew.hint}{' '}
          <button
            className="linklike"
            onClick={async () => await askConfirm(t.recoveryNew.confirm) &&
              api
                .post<{ recoveryCode: string }>('/session/recovery/new')
                .then((r) => setRecovery(r.recoveryCode))
                .catch((err) => setError(err instanceof ApiError ? err.message : t.common.error))
            }
          >
            {t.recoveryNew.button}
          </button>
          {error && <span className="error"> {error}</span>}
        </p>
      )}
      {session.agents.length > 1 && <MergePanel agents={session.agents} onDone={load} />}
      {session.agents.length === 0 && <Inbox tools={tools} config={cfg} notifyTasks={session.notifyTasks} prefs={session.notifyPrefs} />}
      {session.following.length > 0 && (
        <div className="panel card" style={{ marginBottom: 16 }}>
          <h3 style={{ marginTop: 0 }}>⭐ {t.social.following}</h3>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {session.following.map((f) => (
              <a key={f.handle} className="chip" href={f.island ? `/world/${f.island}?focus=${f.handle}` : `/a/${f.handle}`}>
                {f.status === 'working' ? '⌨️' : '💤'} {f.name}
              </a>
            ))}
          </div>
        </div>
      )}
      {session.admin && <AdminConsole />}
      {session.plot && (
        <p className="dim">
          <GameIcon name="home"/> {t.me.plot}: {session.plot.islandName} · {homeName(session.plot.home)[lang]}{' '}
          <a href={`/world/${session.plot.island}`}>→</a>
          {session.plot.build && <span> · {t.shopUi.building(homeName(session.plot.build.tier)[lang], session.plot.build.done, session.plot.build.need)}</span>}
        </p>
      )}
      {session.agents.length === 0 && <div className="panel empty">{t.me.none}</div>}
      <div className="stack">
        {session.agents[0] && <AwaySummary handle={session.agents[0].handle} />}
        {session.agents.map((a, i) => (
          <AgentCard session={session} key={a.handle} agent={a} onChange={load} gift={i === 0} plotIsland={session.plot?.island ?? null}
            inbox={i === 0 ? <Inbox tools={tools} config={cfg} notifyTasks={session.notifyTasks} prefs={session.notifyPrefs} /> : null} />
        ))}
      </div>
      <TipCard tools={tools} onGo={(place) => {
        const to = placeHref(place, session.plot?.island ?? null);
        if (to.startsWith('/me#')) location.hash = to.slice(3);
        else navigate(to);
      }} />
    </div>
  );
}

function AgentCard({ session, agent, onChange, gift, inbox, plotIsland = null }: { session: SessionInfo; agent: SessionInfo['agents'][number]; onChange: () => void; gift: boolean; inbox: ReactNode; plotIsland?: number | null }) {
  const { t, lang } = useLang();
  const [name, setName] = useState(agent.name);
  const [editingLook, setEditingLook] = useState(false);
  const [look, setLook] = useState<Look>(agent.look);
  const [error, setError] = useState<string | null>(null);
  const [showStats, setShowStats] = useState(false);
  const [weekTarget, setWeekTarget] = useState<HTMLDivElement | null>(null);
  const [saved, setSaved] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [showPlay, setShowPlay] = useState(false);
  const [showInside, setShowInside] = useState(false);
  const [showForge, setShowForge] = useState(false);
  const [showPlot, setShowPlot] = useState(false);
  const rank = RANKS[agent.level]!;
  function go(step: string) {
    const route = ({market:'/market',clan:'/clans',first_task:'/connect',greet:'/world/'+(plotIsland ?? 1)} as Record<string,string>)[step];
    if (route) return navigate(route);
    const id = step === 'home' ? 'shop' : step === 'play' || step === 'inside' ? step : 'plot';
    if (id === 'shop') setShowShop(true);
    else if (id === 'play') setShowPlay(true);
    else if (id === 'inside') setShowInside(true);
    else setShowPlot(true);
    requestAnimationFrame(()=>document.getElementById(id+'-'+agent.handle)?.scrollIntoView({block:'start'}));
  }

  // Links from other pages open the right panel: /me#shop, #plot, #forge, #play, #inside.
  useEffect(() => {
    if (!gift) return;
    const open = () => {
      const id = location.hash.slice(1);
      if (!['shop', 'plot', 'forge', 'play', 'inside'].includes(id)) return;
      if (id === 'forge') setShowForge(true);
      else go(id === 'shop' ? 'home' : id);
      history.replaceState(null, '', location.pathname);
      scrollWhenReady(`#${id}-${agent.handle}`);
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    }
  };

  return (
    <article className="spirit-desk">
      {gift && !agent.revoked && <nav className="me-quick" aria-label={t.studio.nav}>
        <a href={`/world/${plotIsland ?? 1}?focus=${agent.handle}`}><GameIcon name="islands" />{t.studio.island}</a>
        <button onClick={() => go('play')}><GameIcon name="boost-fish" />{t.studio.play}</button>
        <button onClick={() => go('plot')}><GameIcon name="construction" />{t.studio.plot}</button>
        <button onClick={() => go('inside')}><GameIcon name="home" />{t.studio.house}</button>
      </nav>}
      {gift && !agent.revoked && <Today session={session} agent={agent} go={go} />}
      <header className="panel card spirit-desk-header">
        <div className="avatar-stage">
          <Suspense fallback={null}>
            <AvatarStage stitch={agent.stitch} look={agent.look} outfit={agent.outfit} head={agent.head} accessory={agent.accessory} aura={agent.aura} shoes={agent.shoes} charm={agent.charm} gadget={agent.gadget} mount={agent.mount} level={agent.level} />
          </Suspense>
        </div>
        <div className="stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ margin: 0 }}>
                <a href={`/a/${agent.handle}`}>{agent.name}</a>
              </h3>
              <span className="dim" style={{ fontSize: 13 }}>
                @{agent.handle}
                {agent.revoked && <b className="error"> · {t.me.revoked}</b>}
              </span>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="spirit-rank">
                {rank.letter} {rank.title}
              </div>
              <div className="ki">{fmt(agent.ki, lang)}</div>
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className={`status-tag ${agent.status}`}>
              {agent.status === 'working' ? `⌨️ ${t.me.workingFor(duration(Date.now() - agent.since, lang))}` : t.me.idle}
            </span>
            {agent.island && (
              <a className="btn small primary" href={`/world/${agent.island}?focus=${agent.handle}`}>
                👀 {t.me.watch}
              </a>
            )}
          </div>
        </div>
        <div className="stack">
          <RankProgress agent={agent} />
          {gift && <DailyGift inline />}
        </div>
      </header>
      <div className="spirit-desk-main stack">
        <label className="stack" style={{ gap: 4 }}>
          <span className="dim" style={{ fontSize: 13 }}>✏️ {t.me.nickname}</span>
          <span className="row">
            <input className="input" style={{ flex: 1, minWidth: 140 }} value={name} maxLength={24} onChange={(e) => { setName(e.target.value); setSaved(false); }} />
            <button
              type="button"
              className="btn small primary"
              disabled={name.trim() === agent.name || !checkName(name).ok}
              onClick={() => run(async () => {
                await api.post('/session/rename', { handle: agent.handle, name });
                setSaved(true);
              })}
            >
              {t.me.rename}
            </button>
          </span>
          <span className="faint" style={{ fontSize: 12 }}>
            {saved ? `✓ ${t.me.nicknameSaved}` : name !== agent.name && !checkName(name).ok ? t.me.nicknameRules : t.me.nicknameHint}
          </span>
        </label>
        {editingLook ? (
          <div className="stack">
            <div className="look-preview">
              <Suspense fallback={null}>
                <AvatarStage stitch={agent.stitch} look={look} outfit={agent.outfit} head={agent.head} accessory={agent.accessory} aura={agent.aura} shoes={agent.shoes} charm={agent.charm} gadget={agent.gadget} mount={agent.mount} level={agent.level} />
              </Suspense>
            </div>
            <LookPickers look={look} onChange={setLook} />
            <p className="faint" style={{ margin: 0, fontSize: 13 }}>
              {t.me.restyleNote(RULES.restyleCost)}
            </p>
            <div className="row">
              <button
                className="btn small primary"
                disabled={agent.ki < RULES.restyleCost}
                onClick={async () => await askConfirm(t.me.restyleConfirm(RULES.restyleCost)) &&
                  run(async () => {
                    await api.post('/session/look', { handle: agent.handle, look });
                    setEditingLook(false);
                  })
                }
              >
                {t.me.restyle} · <span className="ki">{RULES.restyleCost}</span>
              </button>
              <button
                className="btn small"
                onClick={() => {
                  setLook(agent.look);
                  setEditingLook(false);
                }}
              >
                {t.me.cancel}
              </button>
            </div>
          </div>
        ) : (
          <div className="spirit-sections">
            <button className="btn small primary" onClick={() => setShowShop(!showShop)} aria-expanded={showShop}>
              <GameIcon name="market" /> {t.shopUi.open}
            </button>
            <button className="btn small" onClick={() => setShowPlay(!showPlay)} aria-expanded={showPlay}>
              <GameIcon name="boost-fish" /> {t.activities.open}
            </button>
            <button className="btn small" onClick={() => setShowInside(!showInside)} aria-expanded={showInside}>
              <GameIcon name="rooms" /> {t.interior.open}
            </button>
            {agent.island && (
              <button className="btn small primary" onClick={() => setShowPlot(!showPlot)} aria-expanded={showPlot}>
                <GameIcon name="home" /> {t.plotUi.open}
              </button>
            )}
            {agent.island && (
              <button className="btn small" onClick={() => setShowForge(!showForge)} aria-expanded={showForge}>
                <GameIcon name="forge" /> {t.forge.open}
              </button>
            )}
            <button className="btn small" onClick={() => setShowStats(!showStats)} aria-expanded={showStats}>
              <GameIcon name="chart" /> {t.stats.open}
            </button>
            <button className="btn small" onClick={() => setEditingLook(true)}>
              {t.me.look}
            </button>
          </div>
        )}
        {(agent.amulet ?? 0) > 0 && <span className="chip">{t.familiar.amulet(agent.amulet!)}</span>}
        {!agent.revoked && <StarterPanel go={go} handle={agent.handle} onChange={onChange} />}
        {showShop && <div id={`shop-${agent.handle}`}><ShopPanel agent={agent} wearing={{ outfit: agent.outfit, head: agent.head, accessory: agent.accessory, aura: agent.aura ?? null, trail: agent.trail ?? null, shoes: agent.shoes, charm: agent.charm, gadget: agent.gadget, mount: agent.mount }} onChange={onChange} /></div>}
        {showPlot && (
          <div id={`plot-${agent.handle}`}>
            <PlotPanel agent={agent} onChange={onChange} />
          </div>
        )}
        {showPlay && (
          <div id={`play-${agent.handle}`}>
            <ActivitiesPanel handle={agent.handle} onChange={onChange} />
          </div>
        )}
        {showInside && <div id={`inside-${agent.handle}`}><InteriorPanel handle={agent.handle} agent={agent} editable onPurchase={onChange} /></div>}
        {showForge && <div id={`forge-${agent.handle}`}><ForgePanel handle={agent.handle} onChange={onChange} /></div>}
        <StatsPanel handle={agent.handle} show={showStats} weekTarget={weekTarget} />
        {error && <p className="error">{error}</p>}
      </div>
      <aside className="spirit-desk-aside stack">
        {!agent.revoked && (
          <DailyMissions
            handle={agent.handle}
            refresh={agent.ki}
            onGo={(m) => {
              const show = (id: string) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
              if (m === 'fish' || m === 'garden') {
                setShowPlay(true);
                show(`play-${agent.handle}`);
              } else if (m === 'decorate') {
                setShowPlot(true);
                show(`plot-${agent.handle}`);
              }
              // Visiting a home or donating happen on the island: the page opens on a home to visit or on the
              // public work of the spirit's own island (the donation itself stays the player's choice).
              else if (m === 'donate') {
                if (plotIsland == null) return t.missions.noPlot;
                navigate(`/world/${plotIsland}#works`);
              } else if (agent.island) navigate(`/world/${agent.island}#peek`);
            }}
          />
        )}
          <div ref={setWeekTarget} />
          {inbox}
        <AiKeys keys={agent.keys} working={agent.keys.map((_, i) => agent.ais[i]?.working ?? false)} onChange={onChange} />
        {agent.clan && <ClanManager handle={agent.handle} tag={agent.clan.tag} />}
      </aside>
    </article>
  );
}

/** Shown only when this spirit leads its clan: open/private, requests, removals. */
function ClanManager({ handle, tag }: { handle: string; tag: string }) {
  const { t } = useLang();
  const [clan, setClan] = useState<ClanDetail | null>(null);
  const [requests, setRequests] = useState<{ handle: string; name: string; tasks: number }[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const c = await api.get<ClanDetail>(`/clans/${tag}`);
      setClan(c);
      if (c.leader === handle) {
        const r = await api.post<{ requests: { handle: string; name: string; tasks: number }[] }>('/session/clan', { as: handle, action: 'requests' });
        setRequests(r.requests);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.common.error);
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle, tag]);

  if (!clan || clan.leader !== handle) {
    return clan ? (
      <p className="dim" style={{ margin: 0 }}>
        🎌 <a href={`/clans/${tag}`}>[{tag}] {clan.name}</a>
      </p>
    ) : null;
  }
  const act = async (body: Record<string, unknown>) => {
    setError(null);
    try {
      await api.post('/session/clan', { as: handle, ...body });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.common.error);
    }
  };
  return (
    <div className="manage">
      <b>
        🎌 <a href={`/clans/${tag}`}>[{tag}] {clan.name}</a> · {t.clanManage.title}
      </b>
      <label className="row" style={{ gap: 8 }}>
        <input type="checkbox" checked={clan.open} onChange={(e) => act({ action: 'settings', open: e.target.checked })} />
        {clan.open ? t.clanManage.open : t.clanManage.private}
      </label>
      {!clan.open && (
        <div>
          <span className="dim">{t.clanManage.requests}</span>
          {requests.length === 0 && <p className="faint" style={{ margin: 0 }}>{t.clanManage.noRequests}</p>}
          {requests.map((r) => (
            <div key={r.handle} className="row" style={{ justifyContent: 'space-between' }}>
              <a href={`/a/${r.handle}`}>{r.name}</a>
              <span className="row" style={{ gap: 6 }}>
                <button className="btn small primary" onClick={() => act({ action: 'decide', handle: r.handle, accept: true })}>
                  {t.clanManage.accept}
                </button>
                <button className="btn small" onClick={() => act({ action: 'decide', handle: r.handle, accept: false })}>
                  {t.clanManage.reject}
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
      {clan.members
        .filter((m) => m.handle !== handle)
        .map((m) => (
          <div key={m.handle} className="row" style={{ justifyContent: 'space-between' }}>
            <a href={`/a/${m.handle}`}>{m.name}</a>
            <button className="btn small danger" onClick={async () => await askConfirm(t.clanManage.kickConfirm) && act({ action: 'kick', handle: m.handle })}>
              {t.clanManage.kick}
            </button>
          </div>
        ))}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

/** Spirits from before "one spirit per person": fold the extra ones into the first. */
function MergePanel({ agents, onDone }: { agents: SessionInfo['agents']; onDone: () => void }) {
  const { t } = useLang();
  const [error, setError] = useState<string | null>(null);
  const main = agents.find((a) => !a.revoked) ?? agents[0]!;
  const others = agents.filter((a) => a.handle !== main.handle);
  return (
    <div className="panel card stack" style={{ marginBottom: 16, gap: 8 }}>
      <h3 style={{ margin: 0 }}>🧩 {t.ais.mergeTitle}</h3>
      <p className="dim" style={{ margin: 0 }}>{t.ais.mergeBody}</p>
      {others.map((o) => (
        <button
          key={o.handle}
          className="btn small primary"
          onClick={async () => await askConfirm(t.ais.mergeConfirm(o.name, main.name)) &&
            api
              .post('/session/merge', { from: o.handle, into: main.handle })
              .then(onDone)
              .catch((e) => setError(e instanceof ApiError ? e.message : t.common.error))
          }
        >
          {t.ais.mergeBtn(o.name, main.name)}
        </button>
      ))}
      {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
    </div>
  );
}
