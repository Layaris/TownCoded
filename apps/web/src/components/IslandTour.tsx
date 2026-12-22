import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { TourStep, WorldSnapshot } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { play } from '../sfx';
import { plotToWorld } from '../three/layout';
import { doorsOf, type Steering } from '../three/walkGround';
import { drawOmikuji, itemName, type GuideTools, type Place } from './Guide';

/** The steps left behind, so a tour closed halfway goes on from there. */
const saved = (handle: string) => `tc_tour_${handle}`;
function recall(handle: string): TourStep[] {
  try {
    const list = JSON.parse(localStorage.getItem(saved(handle)) ?? '[]') as unknown;
    return Array.isArray(list) ? (list as TourStep[]) : [];
  } catch {
    return [];
  }
}

/** Where Kon waits for each step, a spot the spirit can stand on. */
function spots(world: WorldSnapshot, handle: string, neighbour: string | null): Partial<Record<TourStep, { x: number; z: number; wait?: { x: number; z: number } }>> {
  const slot = world.agents.find((a) => a.handle === handle)?.plot;
  const doors = doorsOf(world, handle);
  const bed = doors.find((d) => d.kind === 'garden');
  const door = (who: string | null) => doors.find((d) => d.kind === 'home' && d.handle === who);
  const home = slot != null ? plotToWorld(slot, 0, 4) : { x: 3, z: 3 };
  const far = Math.hypot(home.x, home.z) || 1;
  const towards = (r: number) => ({ x: (home.x / far) * r, z: (home.z / far) * r });
  return {
    moves: towards(Math.max(3.6, far - 3)),
    home: door(handle),
    // Off the bed, or the fox would hide what there is to tap.
    garden: bed && { x: bed.x, z: bed.z, wait: plotToWorld(slot!, -1.4, 2.2) },
    fish: doors.find((d) => d.kind === 'fish'),
    greet: door(neighbour),
    omikuji: towards(2.3),
  };
}

/**
 * The tour of the island with Kon the fox: it runs ahead, waits, says what the place is for, and the player tries it.
 * What was tried is checked by the server; the page only reports the first two steps.
 */
export function IslandTour({ handle, world, tools, steering, covered, action, onPlace, onEnter, onEnd }: {
  handle: string;
  world: WorldSnapshot;
  tools: GuideTools;
  steering: MutableRefObject<Steering>;
  covered: boolean;
  /** What the E key does here. */
  action: MutableRefObject<(() => void) | null>;
  onPlace: (place: Place) => void;
  onEnter: () => void;
  onEnd: () => void;
}) {
  const { t, lang } = useLang();
  const w = t.helper.tour;
  const { guide, act, reload } = tools;
  // The neighbour is chosen once: after the greeting the server would point at the next one.
  const [neighbour] = useState(guide?.neighbour ?? null);
  const places = useMemo(() => spots(world, handle, neighbour), [world.island.id, handle, neighbour]);
  const steps = (guide?.tour.steps ?? []).filter((s) => s.open && places[s.id]);
  // Steps already paid are not repeated, unless the whole tour is taken again.
  const [passed, setPassed] = useState<TourStep[]>(() => {
    const paid = guide?.tour.done || steps.every((s) => s.paid) ? [] : steps.filter((s) => s.paid).map((s) => s.id);
    const both = [...new Set([...recall(handle), ...paid])];
    return steps.some((s) => !both.includes(s.id)) ? both : paid;
  });
  const step = steps.find((s) => !passed.includes(s.id));
  useEffect(() => {
    try {
      if (step) localStorage.setItem(saved(handle), JSON.stringify(passed));
      else localStorage.removeItem(saved(handle));
    } catch {
      // Private window: the tour starts from the first step not done yet.
    }
  }, [passed, !step, handle]);
  /** The server refused what the step asks: nobody is kept here by an error. */
  const [refused, setRefused] = useState(false);
  const [near, setNear] = useState(false);
  const [moves, setMoves] = useState({ jump: false, slide: false });
  const [msg, setMsg] = useState('');
  const [gift, setGift] = useState(0);
  const [prize, setPrize] = useState<{ item?: string; ki: number } | null>(null);
  const busy = useRef(false);
  const id = step?.id;

  useEffect(() => {
    const s = steering.current;
    s.lead = (id && places[id]) || null;
    s.onLead = setNear;
    setNear(false);
    setMsg('');
    setRefused(false);
    setGift(0);
    return () => {
      s.lead = null;
      s.onLead = undefined;
    };
  }, [id, places, steering]);
  useEffect(() => {
    if (id !== 'moves') return;
    const s = steering.current;
    s.onMove = (what) => setMoves((m) => (m[what] ? m : { ...m, [what]: true }));
    return () => {
      s.onMove = undefined;
    };
  }, [id, steering]);
  const reached = id === 'moves' && moves.jump && moves.slide;
  useEffect(() => {
    if (reached && !step?.ready) void act('reached', id).catch(() => setRefused(true));
  }, [reached, id]);
  // Back from a window: ask what was done there.
  useEffect(() => {
    if (!covered) void reload();
  }, [covered, reload]);
  const ready = !!step?.ready && (near || id === 'moves');
  useEffect(() => {
    if (!ready || step?.paid || busy.current) return;
    busy.current = true;
    act('collect', id)
      .then((r) => {
        play('mission');
        setGift(r.ki ?? 0);
        if (r.capsule) setPrize({ item: r.capsule.item, ki: 0 });
        else if (r.guide?.tour.done) setPrize({ ki: r.ki ?? 0 });
      })
      .catch(() => undefined)
      .finally(() => {
        busy.current = false;
      });
  }, [ready, step?.paid, id]);

  const next = () => id && setPassed((p) => [...p, id]);
  const run = async (fn: () => Promise<string>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg(e instanceof ApiError ? t.helper.errors[e.code] ?? t.common.error : t.common.error);
      setRefused(true);
    }
    busy.current = false;
    void reload();
  };
  const enter = () => {
    void act('reached', 'home').catch(() => setRefused(true));
    onEnter();
  };
  const why = step?.blocked && !step.ready ? w.blocked[step.blocked]!(step.at ? new Date(step.at).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }) : '') : '';
  const name = world.agents.find((a) => a.handle === neighbour)?.name ?? '';
  const main: { text: string; go: () => void } | null =
    !step ? { text: w.bye, go: onEnd }
    : ready ? { text: w.next, go: next }
    : !near ? null
    : step.blocked ? { text: w.later, go: next }
    : id === 'home' ? { text: w.home[2]!, go: enter }
    : id === 'garden' || id === 'fish' ? { text: w[id][2]!, go: () => onPlace(id) }
    : id === 'greet' ? { text: `${w.greet[2]} ${name}`, go: () => void run(async () => (await api.post('/session/act', { handle, action: 'emote', emote: 'wave', to: neighbour }), t.helper.greeted(name))) }
    : id === 'omikuji' ? { text: w.omikuji[2]!, go: () => void run(() => drawOmikuji(handle, lang, t.helper.noKi)) }
    : null;
  useEffect(() => {
    action.current = main?.go ?? null;
    return () => {
      action.current = null;
    };
  });
  useEffect(() => {
    if (!step) play('levelup');
  }, [!step]);

  const words = id && w[id];
  return (
    <section className="tour-card" aria-live="polite">
      <img src="/assets/icone-v2/fox.svg" alt="" width={36} height={36} />
      <div>
        {step && words ? (
          <>
            <b>{words[0]} <small>{w.of(steps.indexOf(step) + 1, steps.length)}</small></b>
            {id === 'moves' ? (
              <>
                <p>{w.hello} {words[1]} <span className="walk-keys">{words[2]}</span><span className="walk-touch">{words[3]}</span></p>
                <p className="tour-moves"><span data-done={moves.jump || step.ready}>{w.jumped}</span><span data-done={moves.slide || step.ready}>{w.slid}</span></p>
              </>
            ) : <p>{!near ? w.follow[id!] : msg || why || (step.ready ? w.doneHere[id!] ?? words[1] : words[1])}</p>}
          </>
        ) : (
          <>
            <b>{w.end}</b>
            <p>{steps.some((s) => !s.paid) ? w.endLeft(steps.filter((s) => !s.paid).map((s) => w[s.id][0]!)) : prize?.item ? w.endText(itemName(prize.item, lang)) : prize?.ki ? w.endKi(prize.ki) : w.endPlain}</p>
          </>
        )}
        <div className="tour-actions">
          {main && <button className="walk-gold" onClick={main.go}>{main.text}<kbd>E</kbd></button>}
          {step && !ready && refused && <button className="tour-skip" onClick={next}>{w.skip}</button>}
          {gift > 0 && <em key={id}>{w.got(gift)}</em>}
        </div>
      </div>
    </section>
  );
}
