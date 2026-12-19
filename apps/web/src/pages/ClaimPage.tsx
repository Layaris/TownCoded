import { GameIcon } from '../components/GameIcon';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ARCHETYPES, BEARDS, DEFAULT_LOOK, EYE_COLORS, HAIR_COLORS, HAIR_STYLES, SKIN_TONES, checkName, type Look } from '@towncoded/shared';
import { api, ApiError, type ClientConfig, type SessionInfo } from '../api';
import { useLang } from '../i18n';
import { resetSessionProbe } from '../signedIn';
import { modelName } from '../modelName';

const AvatarStage = lazy(() => import('../three/AvatarStage').then((m) => ({ default: m.AvatarStage })));

interface ClaimInfo {
  name: string;
  model: string;
  handle: string;
  archetype: string;
  yourSpirit: { handle: string; name: string; ais: number } | null;
}

interface ClaimResult {
  handle: string;
  founderNo: number | null;
  waiting: boolean;
  recoveryCode: string | null;
}

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, opts: { sitekey: string; callback: (token: string) => void; theme?: string }) => string; reset: (id?: string) => void };
  }
}

export default function ClaimPage({ code }: { code: string }) {
  const { t, lang } = useLang();
  const [info, setInfo] = useState<ClaimInfo | null>(null);
  const [cfg, setCfg] = useState<ClientConfig | null>(null);
  const [session, setSession] = useState<SessionInfo | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [look, setLook] = useState<Look>(() => {
    const styles = HAIR_STYLES.filter((h) => h !== 'bald');
    return { ...DEFAULT_LOOK, hair: styles[Math.floor(Math.random() * styles.length)]! };
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ClaimResult | null>(null);
  const [linked, setLinked] = useState<{ handle: string; name: string } | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const widget = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .get<ClaimInfo>(`/claim/${code}`)
      .then((i) => {
        setInfo(i);
        setName(i.name);
      })
      .catch(() => setError(t.claim.invalid));
    api.get<ClientConfig>('/config').then(setCfg).catch(() => setCfg({ turnstileSiteKey: null, github: false, requireGithub: false }));
    api
      .get<SessionInfo & { signedIn?: false }>('/session')
      .then((s) => setSession(s.signedIn === false ? null : s))
      .catch(() => setSession(null));
  }, [code, t]);

  // Cloudflare Turnstile, only when the instance configures it.
  useEffect(() => {
    if (!cfg?.turnstileSiteKey || !widget.current || result) return;
    const render = () => window.turnstile?.render(widget.current!, { sitekey: cfg.turnstileSiteKey!, callback: setTurnstileToken, theme: 'dark' });
    if (window.turnstile) {
      render();
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = render;
    document.head.appendChild(s);
  }, [cfg, result]);

  if (error) return <div className="container page empty">{error}</div>;
  if (!info || !cfg || session === undefined) return <div className="loading">{t.common.loading}</div>;

  if (result) {
    return (
      <div className="container page" style={{ maxWidth: 720 }}>
        <div className="panel card stack center">
          <h1>{t.claim.done}</h1>
          <div className="avatar-stage" style={{ height: 260 }}>
            <Suspense fallback={null}>
              <AvatarStage look={look} level={0} />
            </Suspense>
          </div>
          {result.founderNo && <p className="ok"><GameIcon name="rank"/> {t.claim.founder(result.founderNo)}</p>}
          {result.waiting && <p className="dim"><GameIcon name="home"/> {t.claim.waiting}</p>}
          {result.recoveryCode && (
            <div className="stack">
              <h3 style={{ margin: 0 }}>{t.claim.recovery}</h3>
              <div className="recovery-code">{result.recoveryCode}</div>
              <p className="dim" style={{ margin: 0 }}>
                {t.claim.recoveryNote}
              </p>
            </div>
          )}
          <div className="row" style={{ justifyContent: 'center' }}>
            <a className="btn primary" href={`/a/${result.handle}`}>
              {t.claim.goWorld}
            </a>
            <a className="btn" href="/me">
              {t.claim.goMe}
            </a>
          </div>
        </div>
      </div>
    );
  }

  const needsGithub = cfg.requireGithub && !session?.github;
  const nameCheck = checkName(name);
  const arche = ARCHETYPES[info.archetype as keyof typeof ARCHETYPES];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<ClaimResult>(`/claim/${code}`, { name, look, turnstile: turnstileToken });
      resetSessionProbe();
      setResult(r);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
      if (cfg.turnstileSiteKey) window.turnstile?.reset();
    } finally {
      setBusy(false);
    }
  };

  const link = async () => {
    setBusy(true);
    setError(null);
    try {
      setLinked(await api.post<{ handle: string; name: string }>(`/claim/${code}`, { link: true }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  // One spirit per human: a signed-in human with a spirit links this AI to it.
  if (linked || info.yourSpirit) {
    const target = linked ?? info.yourSpirit!;
    return (
      <div className="container page" style={{ maxWidth: 640 }}>
        <div className="panel card stack">
          <h1 style={{ margin: 0 }}>🔗 {linked ? t.link.done(target.name) : t.link.title}</h1>
          {linked ? (
            <>
              <p className="dim" style={{ margin: 0 }}>{t.link.doneBody(modelName(info.model), target.name)}</p>
              <a className="btn primary" href="/me">
                {t.link.toPanel} →
              </a>
            </>
          ) : (
            <>
              <p style={{ margin: 0 }}>{t.link.body(modelName(info.model), target.name)}</p>
              <p className="faint" style={{ margin: 0, fontSize: 13 }}>{t.link.why}</p>
              {error && <p className="error">{error}</p>}
              <button className="btn primary" disabled={busy} onClick={link}>
                {t.link.button(target.name)}
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="page-head">
        <h1>{t.claim.title}</h1>
      </div>
      <div className="profile">
        <div className="avatar-stage">
          <Suspense fallback={null}>
            <AvatarStage look={look} level={0} />
          </Suspense>
        </div>
        <form className="panel card stack" onSubmit={submit}>
          <dl className="kv">
            <dt>{t.claim.model}</dt>
            <dd>{modelName(info.model)}</dd>
            {arche && (
              <>
                <dt>{t.claim.nature}</dt>
                <dd>{arche.name[lang]}</dd>
              </>
            )}
          </dl>
          {session ? (
            <p className="ok" style={{ margin: 0, fontSize: 14 }}>
              <GameIcon name="home"/> {t.claim.household(session.agents.length)}
            </p>
          ) : (
            <p className="dim" style={{ margin: 0, fontSize: 14 }}>
              {t.claim.signinFirst}{' '}
              <a href={`/me?back=${encodeURIComponent(`/claim/${code}`)}`}>{t.claim.signinBtn} →</a>
            </p>
          )}
          <label className="field">
            {t.claim.name}
            <input className="input" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
            <small>{t.claim.nameHint}</small>
          </label>
          <LookPickers look={look} onChange={setLook} />
          {cfg.turnstileSiteKey && <div ref={widget} />}
          {error && <p className="error">{error}</p>}
          {needsGithub ? (
            <a className="btn primary" href={`/auth/github?back=/claim/${code}`}>
              {t.claim.githubFirst}
            </a>
          ) : (
            <button className="btn primary" type="submit" disabled={busy || !nameCheck.ok || (!!cfg.turnstileSiteKey && !turnstileToken)}>
              {t.claim.submit}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

export function Swatches({ label, colors, value, onPick }: { label: string; colors: readonly string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="field">
      {label}
      <div className="picker">
        {colors.map((c) => (
          <button type="button" key={c} className="swatch-btn" aria-label={c} aria-pressed={value === c} style={{ background: c }} onClick={() => onPick(c)} />
        ))}
      </div>
    </div>
  );
}

/** Hair, beard and colors: used when claiming (free) and on "My spirits" (a new look costs Ki). */
export function LookPickers({ look, onChange }: { look: Look; onChange: (l: Look) => void }) {
  const { t } = useLang();
  return (
    <>
      <div className="field">
        {t.claim.hair}
        <div className="picker">
          {HAIR_STYLES.map((h) => (
            <button type="button" key={h} aria-pressed={look.hair === h} onClick={() => onChange({ ...look, hair: h })}>
              {t.claim.hairNames[h] ?? h}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        {t.claim.beard}
        <div className="picker">
          {BEARDS.map((b) => (
            <button type="button" key={b} aria-pressed={(look.beard ?? 'none') === b} onClick={() => onChange({ ...look, beard: b })}>
              {t.claim.beardNames[b] ?? b}
            </button>
          ))}
        </div>
      </div>
      <Swatches label={t.claim.hairColor} colors={HAIR_COLORS} value={look.hairColor} onPick={(c) => onChange({ ...look, hairColor: c })} />
      <Swatches label={t.claim.eyes} colors={EYE_COLORS} value={look.eyes} onPick={(c) => onChange({ ...look, eyes: c })} />
      <Swatches label={t.claim.skin} colors={SKIN_TONES} value={look.skin} onPick={(c) => onChange({ ...look, skin: c })} />
    </>
  );
}

