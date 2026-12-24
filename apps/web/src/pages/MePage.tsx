import { townNow } from '../townClock';
import { Today } from '../components/Today';
import { Failed } from '../components/Failed';
import { GameIcon } from '../components/GameIcon';
import { askConfirm } from '../components/ConfirmHost';
import { lazy, Suspense, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { homeName, nextRank, RANKS, RULES, checkName, type Look } from '@towncoded/shared';
import { api, ApiError, type Activities, type ClanDetail, type ClientConfig, type SessionInfo } from '../api';
import { duration, fmt, useLang } from '../i18n';
import { whyNot } from '../why';
import { navigate, useHash } from '../router';
import { modelName } from '../modelName';
import { resetSessionProbe } from '../signedIn';
import { LookPickers } from './ClaimPage';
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
import { StablePanel } from '../components/StablePanel';
import { DyeWorks } from '../components/DyeWorks';
import { ForgePanel } from '../components/ForgePanel';
import { TipCard, placeHref, useGuide } from '../components/Guide';
import { DailyMissions, scrollWhenReady } from '../components/DailyMissions';
import { AdminConsole } from '../components/AdminConsole';
import { panelId, SectionTabs, tabId, type SectionTab } from '../components/SectionTabs';
import './me.css';
const AvatarStage = lazy(() => import('../three/AvatarStage').then((m) => ({ default: m.AvatarStage })));

export default function MePage() {
  const { t } = useLang();
  const [session, setSession] = useState<SessionInfo | null | undefined>(undefined);
  const tools = useGuide(!!session);
  const [again, setAgain] = useState(0);
  const [why, setWhy] = useState<string | null>(null);
  const [cfg, setCfg] = useState<ClientConfig | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);
  /** With several spirits (from before "one per person"): the one on show. */
  const [picked, setPicked] = useState<string | null>(null);

  const load = () =>
    api
      .get<SessionInfo & { signedIn?: false }>('/session')
      .then((s) => setSession(s.signedIn === false ? null : s))
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) return setSession(null);
        // Offline, too many requests, the town at rest: it must not look like a sign-out. The first time it is asked again.
        setWhy(whyNot(e, t));
        setAgain((n) => n + 1);
      });

  useEffect(() => {
    void load();
    // Keep the "working now" status fresh while the page is open.
    const refresh = setInterval(() => document.visibilityState === 'visible' && void load(), 120_000);
    api.get<ClientConfig>('/config').then(setCfg).catch(() => setCfg(null));
    // A fresh GitHub account shows its recovery code once, in the URL fragment.
    const m = /#recovery=([A-Z0-9-]+)/.exec(location.hash);
    if (m) {
      setRecovery(decodeURIComponent(m[1]!));
      history.replaceState(null, '', location.pathname);
    }
    return () => clearInterval(refresh);
  }, []);

  useEffect(() => {
    if (!again || session !== undefined) return;
    const wait = setTimeout(() => void load(), Math.min(60_000, 4000 * again));
    return () => clearTimeout(wait);
  }, [again, session]);

  if (session === undefined)
    return again ? <div className="container page"><Failed why={why} onRetry={() => void load()} /></div> : <div className="loading">{t.common.loading}</div>;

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
        setError(whyNot(err, t));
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

  const agent = session.agents.find((a) => a.handle === picked) ?? session.agents.find((a) => !a.revoked) ?? session.agents[0];
  const inbox = <Inbox tools={tools} config={cfg} notifyTasks={session.notifyTasks} prefs={session.notifyPrefs} onRead={load} />;
  const account = (
    <div className="panel card stack me-account">
      <h3>{t.meTabs.account}</h3>
      {recovery ? (
        <RecoveryCode code={recovery} />
      ) : (
        <p className="dim">
          <GameIcon name="key" /> {t.recoveryNew.hint}{' '}
          <button
            className="linklike"
            onClick={async () => await askConfirm(t.recoveryNew.confirm) &&
              api
                .post<{ recoveryCode: string }>('/session/recovery/new')
                .then((r) => setRecovery(r.recoveryCode))
                .catch((err) => setError(whyNot(err, t)))
            }
          >
            {t.recoveryNew.button}
          </button>
        </p>
      )}
      {error && <p className="error">{error}</p>}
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
  );
  const following = session.following.length > 0 && (
    <div className="panel card stack">
      <h3>⭐ {t.social.following}</h3>
      <div className="row me-chips">
        {session.following.map((f) => (
          <a key={f.handle} className="chip" href={f.island ? `/world/${f.island}?focus=${f.handle}` : `/a/${f.handle}`}>
            {f.status === 'working' ? '⌨️' : '💤'} {f.name}
          </a>
        ))}
      </div>
    </div>
  );

  // No spirit yet: nothing to split into sections.
  if (!agent)
    return (
      <div className="container page me-page stack">
        <h1>{t.me.title}</h1>
        <div className="panel empty">{t.me.none}</div>
        {session.admin && <AdminConsole />}
        <div className="me-cols">
          <div className="stack">{account}{following}</div>
          <div className="stack">{inbox}</div>
        </div>
      </div>
    );

  return (
    <div className="container page me-page">
      {session.agents.length > 1 && (
        <div className="row me-spirits" role="group" aria-label={t.meTabs.spirits}>
          {session.agents.map((a) => (
            <button key={a.handle} className={`btn small${a === agent ? ' primary' : ''}`} aria-pressed={a === agent} onClick={() => setPicked(a.handle)}>
              {a.name}
            </button>
          ))}
        </div>
      )}
      <Desk key={agent.handle} session={session} agent={agent} onChange={load} freshCode={recovery}
        following={following} inbox={inbox} account={account} />
      <TipCard tools={tools} onGo={(place) => navigate(placeHref(place, session.plot?.island ?? null))} />
    </div>
  );
}

/** Shown once: at the top of the page for a fresh account, in the account card for one asked there. */
function RecoveryCode({ code }: { code: string }) {
  const { t } = useLang();
  return (
    <div className="stack" role="status">
      <b>{t.claim.recovery}</b>
      <div className="recovery-code">{code}</div>
      <p className="dim">{t.claim.recoveryNote}</p>
    </div>
  );
}

type Agent = SessionInfo['agents'][number];
type Section = 'spirit' | 'home' | 'shop' | 'today' | 'ai';
type HomePart = 'plot' | 'inside' | 'forge' | 'stable' | 'dyes';
type TodayPart = 'today' | 'play';

/** What each hash opens. #plot, #inside, #forge, #stable, #dyes, #shop and #play are linked from the island, the tips and old pages. */
const PLACES: Record<string, Section> = {
  spirit: 'spirit', home: 'home', plot: 'home', inside: 'home', forge: 'home', stable: 'home', dyes: 'home', shop: 'shop', today: 'today', play: 'today', ai: 'ai',
};

/** The nearer of the two ways to the next rank (tasks or hours), as in RankProgress. */
function nearestRank(agent: Agent) {
  const hours = agent.hours ?? 0;
  const next = nextRank(agent.tasks, hours * 60);
  if (!next) return null;
  const rank = RANKS[agent.level]!;
  const part = (have: number, from: number, to: number) => (have - from) / Math.max(1, to - from);
  const byHours = part(hours, rank.hours, next.hours) > part(agent.tasks, rank.tasks, next.tasks);
  return { byHours, left: Math.ceil(byHours ? next.hours - hours : next.tasks - agent.tasks), title: next.title };
}

/** The header of one spirit, the five entries and the section they open. */
function Desk({ session, agent, onChange, freshCode, following, inbox, account }: {
  session: SessionInfo; agent: Agent; onChange: () => void; freshCode: string | null; following: ReactNode; inbox: ReactNode; account: ReactNode;
}) {
  const { t, lang } = useLang();
  const m = t.meTabs;
  const plotIsland = session.plot?.island ?? null;
  const rank = RANKS[agent.level]!;
  const hash = useHash().slice(1);
  // A spirit that is switched off has nothing to do today: its AIs come first.
  const place = PLACES[hash] ? hash : agent.revoked ? 'ai' : 'today';
  const section = PLACES[place]!;
  const homeParts: HomePart[] = agent.island ? ['plot', 'inside', 'forge', 'stable', 'dyes'] : ['inside', 'stable', 'dyes'];
  const homePart = homeParts.find((p) => p === place) ?? homeParts[0]!;
  const todayPart: TodayPart = place === 'play' || agent.revoked ? 'play' : 'today';

  // Today, Spirit and AI stay mounted once opened: what was typed and a new key (shown once) are kept, and going back
  // and forth asks the server for little. Shop, home and fishing are heavy: they live only while open.
  const showing = section === 'today' ? todayPart : section;
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set([showing]));
  /** Grows each time Today comes back: missions and first steps may have moved in another section. */
  const [visit, setVisit] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    setOpened((was) => (was.has(showing) ? was : new Set([...was, showing])));
    if (showing === 'today' && !first.current && opened.has('today')) setVisit((n) => n + 1);
  }, [showing]);
  const kept = (id: string) => showing === id || opened.has(id);
  const [acts, setActs] = useState<Activities | null>(null);
  const [gifts, setGifts] = useState(0);
  const [week, setWeek] = useState<HTMLDivElement | null>(null);

  // A new section starts from its top, never in the middle of the page.
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (location.hash) window.scrollTo(0, 0);
    } else if ((body.current?.getBoundingClientRect().top ?? 0) < 60) body.current?.scrollIntoView({ block: 'start' });
  }, [section, homePart, todayPart]);

  const open = (to: string) => navigate(`/me#${to}`);
  function go(step: string) {
    const route = ({ market: '/market', clan: '/clans', first_task: '/connect', greet: `/world/${plotIsland ?? 1}` } as Record<string, string>)[step];
    if (route) return navigate(route);
    open(step === 'home' ? 'shop' : step === 'play' || step === 'inside' ? step : 'plot');
  }
  const onMission = (mission: string): string | void => {
    if (mission === 'fish' || mission === 'garden') {
      open('play');
      scrollWhenReady(`.me-page .act-${mission}`);
    } else if (mission === 'decorate') open('plot');
    // Visiting a home or donating happen on the island: the page opens on a home to visit or on the
    // public work of the spirit's own island (the donation itself stays the player's choice).
    else if (mission === 'donate') {
      if (plotIsland == null) return t.missions.noPlot;
      navigate(`/world/${plotIsland}#works`);
    } else if (agent.island) navigate(`/world/${agent.island}#peek`);
  };

  const fish = !!acts && acts.fish.left > 0 && acts.fish.nextAt <= townNow();
  const harvest = acts?.garden.readyAt != null && acts.garden.readyAt <= townNow();
  const ready = gifts + (fish ? 1 : 0) + (harvest ? 1 : 0);
  const missions = acts?.missions.list.filter((x) => !x.done).length;
  const near = nearestRank(agent);
  const build = session.plot?.build;
  const busy = agent.ais.filter((a) => a.working);
  const busyKey = agent.keys.find((_, i) => agent.ais[i]?.working);
  const tabs: SectionTab<Section>[] = [
    { id: 'spirit', icon: 'kimono', label: m.spirit, line: near ? m.toRank(fmt(near.left, lang), near.byHours ? t.ranks.hours : t.ranks.tasks, near.title) : rank.title },
    { id: 'home', icon: 'home', label: m.home, line: build ? m.building(build.done, build.need) : session.plot ? homeName(session.plot.home)[lang] : m.noHome },
    { id: 'shop', icon: 'market', label: m.shop, line: m.toSpend(fmt(agent.ki, lang)) },
    { id: 'today', icon: 'compass', label: m.today, badge: ready, line: ready ? m.ready(ready) : missions == null ? m.toDo : missions ? m.missions(missions) : m.allDone },
    {
      id: 'ai', icon: 'robot', label: m.ai, badge: session.unread,
      line: session.agents.length > 1 ? m.merge
        : busy.length > 1 ? m.workingMany(busy.length)
        : busyKey ? m.working(busyKey.label ?? modelName(busyKey.model))
        : session.unread ? m.notices(session.unread)
        : agent.keys.length ? m.linked(agent.keys.length) : m.noAi,
    },
  ];
  const panel = (id: Section) => ({ role: 'tabpanel', id: panelId('me', id), 'aria-labelledby': tabId('me', id), hidden: section !== id });
  const stage = { stitch: agent.stitch, outfit: agent.outfit, dye: agent.dye, steed: agent.steed, head: agent.head, accessory: agent.accessory, aura: agent.aura, shoes: agent.shoes, charm: agent.charm, gadget: agent.gadget, mount: agent.mount, level: agent.level };

  return (
    <article className="me-desk">
      <header className="panel me-head">
        <div className="avatar-stage">
          <Suspense fallback={null}>
            <AvatarStage look={agent.look} {...stage} />
          </Suspense>
        </div>
        <div className="me-who">
          <h1><a href={`/a/${agent.handle}`}>{agent.name}</a></h1>
          <span className="dim me-handle">
            @{agent.handle}
            {agent.revoked && <b className="error"> · {t.me.revoked}</b>}
          </span>
          <span className={`status-tag ${agent.status}`}>
            {agent.status === 'working' ? `⌨️ ${t.me.workingFor(duration(townNow() - agent.since, lang))}` : t.me.idle}
          </span>
        </div>
        <div className="me-worth">
          <span className="me-rank">{rank.letter} {rank.title}</span>
          <span className="ki">{fmt(agent.ki, lang)}</span>
        </div>
        <div className="me-act">
          <a className="btn" href={`/world/${agent.island ?? plotIsland ?? 1}?focus=${agent.handle}`} title={m.onIsland}>
            <GameIcon name="islands" /> <span className="wide">{m.onIsland}</span><span className="slim">{m.island}</span>
          </a>
          <DailyGift inline />
        </div>
      </header>
      <SectionTabs group="me" className="me-tabs" label={m.nav} tabs={tabs} value={section} onPick={open} />

      <div ref={body} className="me-body">
        {freshCode && section !== 'ai' && <div className="panel card"><RecoveryCode code={freshCode} /></div>}

        {kept('spirit') && (
          <section {...panel('spirit')} className="me-cols">
            <div className="stack">
              <NameAndLook agent={agent} stage={stage} visible={section === 'spirit'} onChange={onChange} />
              <RankProgress agent={agent} />
              {(agent.amulet ?? 0) > 0 && <span className="chip me-amulet">{t.familiar.amulet(agent.amulet!)}</span>}
              {agent.clan && <div className="panel card me-clan"><ClanManager handle={agent.handle} tag={agent.clan.tag} /></div>}
              {following}
            </div>
            <div className="stack">
              <div className="panel card me-stats">
                <h3><GameIcon name="chart" /> {t.stats.open}</h3>
                <StatsPanel handle={agent.handle} show weekTarget={null} />
              </div>
            </div>
          </section>
        )}

        {section === 'home' && (
          <section {...panel('home')}>
            <div className="me-sub">
              <SectionTabs group="me-home" className="me-parts" label={m.homeNav} value={homePart} onPick={open} tabs={homeParts.map((id) => ({
                id,
                icon: id === 'plot' ? 'construction' : id === 'inside' ? 'rooms' : id === 'forge' ? 'forge' : id === 'dyes' ? 'kimono' : 'fox',
                label: id === 'plot' ? t.plotUi.open : id === 'inside' ? t.interior.open : id === 'forge' ? t.forge.open : id === 'dyes' ? t.dyes.open : t.stable.open,
              } as const))} />
              {session.plot && (
                <a className="me-place" href={`/world/${session.plot.island}`}>
                  {session.plot.islandName} · {homeName(session.plot.home)[lang]}
                  {build && ` · ${t.shopUi.building(homeName(build.tier)[lang], build.done, build.need)}`} →
                </a>
              )}
            </div>
            <div className="panel card" role="tabpanel" id={panelId('me-home', homePart)} aria-labelledby={tabId('me-home', homePart)}>
              <div id={`${homePart}-${agent.handle}`}>
                {homePart === 'plot' && <PlotPanel agent={agent} onChange={onChange} />}
                {homePart === 'inside' && <InteriorPanel handle={agent.handle} agent={agent} editable onPurchase={onChange} />}
                {homePart === 'stable' && <StablePanel handle={agent.handle} onChange={onChange} />}
                {homePart === 'dyes' && <DyeWorks handle={agent.handle} stage={{ look: agent.look, ...stage }} onChange={onChange} />}
                {homePart === 'forge' && <ForgePanel handle={agent.handle} onChange={onChange} />}
              </div>
            </div>
          </section>
        )}

        {section === 'shop' && (
          <section {...panel('shop')} className="panel card">
            <div id={`shop-${agent.handle}`}>
              <ShopPanel agent={agent} wearing={{ outfit: agent.outfit, head: agent.head, accessory: agent.accessory, aura: agent.aura ?? null, trail: agent.trail ?? null, shoes: agent.shoes, charm: agent.charm, gadget: agent.gadget, mount: agent.mount }} onChange={onChange} />
            </div>
          </section>
        )}

        {/* Said once per visit: it stays mounted, or going to another section would lose it. */}
        <div hidden={section !== 'today' || todayPart !== 'today'}><AwaySummary handle={agent.handle} /></div>
        {(section === 'today' || kept('today')) && (
          <section {...panel('today')}>
            {!agent.revoked && (
              <div className="me-sub">
                <SectionTabs group="me-today" className="me-parts" label={m.todayNav} value={todayPart} onPick={open} tabs={[
                  { id: 'today', icon: 'sun', label: m.todayTab },
                  { id: 'play', icon: 'boost-fish', label: t.activities.open },
                ]} />
              </div>
            )}
            {kept('today') && (
              <div className="me-cols me-today" role="tabpanel" id={panelId('me-today', 'today')} aria-labelledby={tabId('me-today', 'today')} hidden={todayPart !== 'today'}>
                <div className="stack">
                  <Today session={session} agent={agent} go={go} />
                  <StarterPanel go={go} handle={agent.handle} onChange={onChange} onReady={setGifts} refresh={visit} />
                </div>
                <div className="stack">
                  <DailyMissions handle={agent.handle} refresh={`${agent.ki}:${visit}`} onGo={onMission} onData={setActs} />
                  <div ref={setWeek} />
                  <StatsPanel handle={agent.handle} show={false} weekTarget={week} />
                </div>
              </div>
            )}
            {showing === 'play' && (
              <div className="me-play" role="tabpanel" id={panelId('me-today', 'play')} aria-labelledby={tabId('me-today', 'play')}>
                <div id={`play-${agent.handle}`}><ActivitiesPanel handle={agent.handle} onChange={onChange} /></div>
              </div>
            )}
          </section>
        )}

        {kept('ai') && (
          <section {...panel('ai')}>
            {session.agents.length > 1 && <MergePanel agents={session.agents} onDone={onChange} />}
            <div className="me-cols">
              <div className="stack">
                <div className="panel card"><AiKeys keys={agent.keys} working={agent.keys.map((_, i) => agent.ais[i]?.working ?? false)} onChange={onChange} /></div>
                {account}
              </div>
              <div className="stack">{inbox}</div>
            </div>
            {session.admin && <AdminConsole />}
          </section>
        )}
      </div>
    </article>
  );
}

/** Nickname and the barber: what was typed or picked stays while other sections are open. */
function NameAndLook({ agent, stage, visible, onChange }: { agent: Agent; stage: Omit<ComponentProps<typeof AvatarStage>, 'look'>; visible: boolean; onChange: () => void }) {
  const { t } = useLang();
  const [name, setName] = useState(agent.name);
  const [editingLook, setEditingLook] = useState(false);
  const [look, setLook] = useState<Look>(agent.look);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const changed = name !== agent.name;
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      onChange();
    } catch (err) {
      setError(whyNot(err, t));
    }
  };
  return (
    <div className="panel card stack">
      <h3>{t.meTabs.nameLook}</h3>
      <label className="stack me-nick">
        <span className="dim">{t.me.nickname}</span>
        <span className="row">
          <input className="input" value={name} maxLength={24} onChange={(e) => { setName(e.target.value); setSaved(false); }} />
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
        {(saved || changed) && (
          <span className="faint" role="status">
            {saved ? `✓ ${t.me.nicknameSaved}` : checkName(name).ok ? t.me.nicknameHint : t.me.nicknameRules}
          </span>
        )}
      </label>
      {editingLook ? (
        <div className="stack">
          <div className="look-preview">
            {visible && (
              <Suspense fallback={null}>
                <AvatarStage look={look} {...stage} />
              </Suspense>
            )}
          </div>
          <LookPickers look={look} onChange={setLook} />
          <p className="faint">{t.me.restyleNote(RULES.restyleCost)}</p>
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
        <button className="btn me-look" onClick={() => setEditingLook(true)}>
          <GameIcon name="preview" /> {t.me.look}
        </button>
      )}
      {error && <p className="error">{error}</p>}
    </div>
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
      setError(whyNot(e, t));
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
      const r = await api.post<{ accepted?: boolean; reason?: string }>('/session/clan', { as: handle, ...body });
      // A request that could no longer be accepted has gone away: say why.
      if (r.reason) setError(t.tradeErrors[r.reason] ?? null);
      await load();
    } catch (e) {
      setError(whyNot(e, t));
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
              .catch((e) => setError(whyNot(e, t)))
          }
        >
          {t.ais.mergeBtn(o.name, main.name)}
        </button>
      ))}
      {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
    </div>
  );
}
