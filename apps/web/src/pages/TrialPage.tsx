import { useEffect, useMemo, useRef, useState } from 'react';
import { seasonAt, seasonTheme } from '@towncoded/shared';
import type { GuideTools } from '../components/Guide';
import WalkHud from '../components/WalkHud';
import { useLang } from '../i18n';
import { navigate } from '../router';
import { play } from '../sfx';
import { plotToWorld } from '../three/layout';
import { WorldScene } from '../three/WorldScene';
import { newSteering } from '../three/walkGround';
import { walkers } from '../three/walkers';
import { ISLAND_R } from '../three/layout';
import { ME, PAGODA, afternoon, trialWorld } from './trialWorld';
import './island-graphics.css';
import './trial.css';

const STEPS = ['moves', 'home', 'cloud', 'race'] as const;
type Step = (typeof STEPS)[number];
/** The guide of the real game talks to the server: here it does nothing. */
const quiet = { guide: null, act: async () => ({}), reload: async () => undefined } as unknown as GuideTools;
const webgl = () => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
};

/** An island to walk on before signing up, with a borrowed spirit. Everything happens in this page. */
export default function TrialPage() {
  const { t, lang } = useLang();
  const w = t.trial;
  const [choice, setChoice] = useState(0);
  const world = useMemo(() => trialWorld(choice, w.you, seasonTheme(seasonAt(Date.now()))), [choice, w.you]);
  const [clock] = useState(() => afternoon());
  const [can3d] = useState(webgl);
  const steering = useRef(newSteering());
  const [round, setRound] = useState(0);
  const [taken, setTaken] = useState(0);
  const [finished, setFinished] = useState<{ ms: number; trace: number[] } | null>(null);
  const [at, setAt] = useState(0);
  const step: Step | undefined = STEPS[at];
  const [did, setDid] = useState({ walk: false, jump: false, slide: false });
  const [closed, setClosed] = useState(false);
  const frame = useRef<HTMLDivElement>(null);

  const next = () => {
    play(at + 1 < STEPS.length ? 'mission' : 'levelup');
    setAt((n) => n + 1);
  };
  useEffect(() => {
    const s = steering.current;
    s.lead = step === 'home' ? (({ x, z }) => ({ x, z }))(plotToWorld(PAGODA, 0, 4)) : null;
    if (step !== 'moves') return;
    s.onMove = (what) => setDid((d) => (d[what] ? d : { ...d, [what]: true }));
    return () => {
      s.onMove = undefined;
    };
  }, [step]);
  // Looks at the spirit a few times a second: enough to know what it has done.
  useEffect(() => {
    if (step !== 'moves' && step !== 'cloud' && step !== 'home') return;
    let far = 0;
    let last: { x: number; z: number } | null = null;
    const id = setInterval(() => {
      const me = walkers.get(ME);
      if (!me) return;
      if (last) far += Math.min(2, Math.hypot(me.x - last.x, me.z - last.z));
      last = { x: me.x, z: me.z };
      if (step === 'moves' && far > 3) setDid((d) => (d.walk ? d : { ...d, walk: true }));
      if (step === 'cloud' && me.cloud && Math.hypot(me.x, me.z) > ISLAND_R + 1.5) next();
      if (step === 'home' && steering.current.lead && Math.hypot(me.x - steering.current.lead.x, me.z - steering.current.lead.z) < 2.6) next();
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  useEffect(() => {
    if (step === 'moves' && did.walk && did.jump && did.slide) next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [did, step]);

  const own = () => navigate('/connect');
  if (!can3d)
    return (
      <div className="trial-plain">
        <p>{w.no3d}</p>
        <a className="btn primary" href="/connect">{w.mine}</a>
        <a className="btn" href="/">{w.exit}</a>
      </div>
    );
  const words = step && w.steps[step];
  const card = (race: () => void) =>
    closed ? null : (
      <section className="tour-card trial-card" aria-live="polite" data-end={!step || undefined}>
        <img src="/assets/icone-v2/fox.svg" alt="" width={36} height={36} />
        <div>
          {words ? (
            <>
              <b>{words[0]} <small>{w.of(at + 1, STEPS.length)}</small></b>
              <p>{words[2] ? <><span className="walk-keys">{words[1]}</span><span className="walk-touch">{words[2]}</span></> : words[1]}</p>
              {step === 'moves' && <p className="tour-moves">{(['walk', 'jump', 'slide'] as const).map((k) => <span key={k} data-done={did[k]}>{w.did[k]}</span>)}</p>}
            </>
          ) : (
            <>
              <b>{w.end}</b>
              <p>{w.endText}</p>
            </>
          )}
          <div className="tour-actions">
            {step === 'race' && <button className="walk-gold" onClick={race}>{w.race}</button>}
            {step ? <button className="tour-skip" onClick={next}>{w.next}</button> : <>
              <button className="walk-gold" onClick={own}>{w.mine}</button>
              <button className="tour-skip" onClick={() => setClosed(true)}>{w.stay}</button>
            </>}
          </div>
        </div>
      </section>
    );
  return (
    <div className="world-page diorama-look trial-page" data-walk data-quiet data-sky="day" data-weather="clear" ref={frame}>
      <div className="world-canvas">
        <WorldScene world={world} clockOffset={clock} mode="full" lang={lang} timeMode="local" weather={world.weather} highlight={[ME]}
          walk={{ handle: ME, steering, round, tour: step === 'home', onDoor: () => undefined, onGate: setTaken, onLap: (ms, trace) => {
            setFinished({ ms, trace });
            // Whoever ran the whole lap has seen enough: the last card waits after the result.
            setAt(STEPS.length);
          } }} />
      </div>
      <WalkHud handle={ME} world={world} steering={steering} door={null} taken={taken} finished={finished} friends={[]} covered={false} tools={quiet}
        touring={false} onTour={() => undefined} onPlace={() => undefined} onDoor={() => undefined}
        onRound={() => {
          setTaken(0);
          setRound((n) => n + 1);
        }}
        onExit={() => navigate('/')}
        demo={{
          card,
          corner: (
            <>
              <button className="trial-look" onClick={() => setChoice((n) => n + 1)}>👘 <i className="walk-long">{w.look}</i></button>
              <button className="walk-gold" onClick={own}>{w.mine}</button>
            </>
          ),
        }} />
    </div>
  );
}
