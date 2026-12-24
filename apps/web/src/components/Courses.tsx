import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { RULES, islandReach, packCourse, readCourse, type CourseCard, type CourseList, type CourseResult, type CourseView, type PieceKind, type WorldSnapshot } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { whyNot } from '../why';
import { skySound } from '../sfx';
import { build, course, draft, keepDraft, leaveCourse, pick, place, runAgain, setCourses, startRun, takeAway, tryDraft, useCourse, useCourses, type CoursePlay } from '../three/courses';
import { landUnder, solidsOf, type Steering } from '../three/walkGround';
import { walkers } from '../three/walkers';
import { clock } from './clock';
import { askConfirm } from './ConfirmHost';
import { Compass } from './Compass';
import './courses.css';

const R = RULES.courses;
const KINDS: PieceKind[] = ['ring', 'stone', 'swing', 'crumble', 'spring', 'start'];
const ICON: Record<PieceKind, string> = { ring: '⭕', stone: '🪨', swing: '☁️', crumble: '🪵', spring: '🍄', start: '🚩' };
const act = <T,>(handle: string, body: Record<string, unknown>) => api.post<T>('/session/act', { action: 'course', handle, ...body });

function useWhy() {
  const { t } = useLang();
  return (e: unknown) => whyNot(e, t, t.course.errors);
}
/** The starts of the island, asked once when the walk begins. */
export async function loadCourses(handle: string): Promise<CourseCard[]> {
  const { courses } = await act<CourseList>(handle, { step: 'list' });
  setCourses(courses);
  return courses;
}
/** In front of the start, looking at the first ring. */
function atStart(steering: MutableRefObject<Steering>) {
  const [start, ...rest] = course.play?.world.pieces ?? [];
  const to = rest.find((p) => p.kind === 'ring');
  if (start) steering.current.warp = { x: start.x, z: start.z, yaw: to ? Math.atan2(to.x - start.x, to.z - start.z) : 0 };
}
export async function runCourse(handle: string, of: string, steering: MutableRefObject<Steering>): Promise<void> {
  const view = await act<CourseView>(handle, { step: 'get', course: of });
  const pieces = readCourse(view.pieces, Infinity);
  if (!pieces) return;
  startRun(view, pieces);
  atStart(steering);
}

/** The tab of the games: the courses of the island, and one's own. */
export function CourseTab({ handle, world, steering, onClose }: { handle: string; world: WorldSnapshot; steering: MutableRefObject<Steering>; onClose: () => void }) {
  const { t } = useLang();
  const w = t.course;
  const why = useWhy();
  const list = useCourses();
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(false);
  const mine = list.find((c) => c.handle === handle);
  const fail = (e: unknown) => setNote(why(e));
  useEffect(() => void loadCourses(handle).then(() => setReady(true)).catch(fail), [handle]);
  const run = (of: string) => void runCourse(handle, of, steering).then(onClose).catch(fail);
  const start = async () => {
    let pieces = draft();
    if (!pieces && mine) {
      try {
        pieces = readCourse((await act<CourseView>(handle, { step: 'get', course: handle })).pieces, Infinity);
      } catch (e) {
        return fail(e);
      }
    }
    if (!pieces) {
      // The start goes on free grass, near where the builder stands.
      const me = walkers.get(handle), land = landUnder(world), solids = solidsOf(world);
      const free = (x: number, z: number) => land(x, z) && solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + 1.3);
      let at = { x: me?.x ?? 0, z: me?.z ?? 9 };
      for (let i = 0; i < 160 && !free(at.x, at.z); i++) at = { x: (me?.x ?? 0) + Math.sin(i * 2.4) * i * 0.08, z: (me?.z ?? 9) + Math.cos(i * 2.4) * i * 0.08 };
      pieces = [{ kind: 'start', x: Math.round(at.x * 10) / 10, y: 0, z: Math.round(at.z * 10) / 10 }];
      keepDraft(pieces);
    }
    build(pieces);
    const yaw = steering.current.yaw + Math.PI, s = pieces[0]!;
    steering.current.warp = { x: s.x - Math.sin(yaw) * 2.6, z: s.z - Math.cos(yaw) * 2.6, yaw };
    onClose();
  };
  const remove = async () => {
    if (!(await askConfirm(w.removeAsk))) return;
    try {
      setCourses((await act<CourseList>(handle, { step: 'remove' })).courses);
    } catch (e) {
      fail(e);
    }
  };
  return (
    <>
      <p>{w.how}</p>
      {note && <p role="status" className="isle-note">{note}</p>}
      <div className="row course-mine">
        <button className="walk-gold" onClick={() => void start()}>🔨 {mine || draft() ? w.edit : w.build}</button>
        {mine && <button onClick={() => void remove()}>{w.remove}</button>}
      </div>
      {ready && !list.length && <p><small>{w.none}</small></p>}
      <ul className="isle-games course-list">
        {list.map((c) => (
          <li key={c.handle}>
            <span aria-hidden="true">🚩</span>
            <div>
              <b>{c.handle === handle ? w.yours : w.of(c.name)}</b>
              <p>{w.rings(c.rings)} · {w.runs(c.runs)}</p>
              {c.best && <p>🏆 {c.best.name} <b>{clock(c.best.ms)}</b></p>}
              {c.mine != null && c.best?.handle !== handle && <p>{w.mine(clock(c.mine))}</p>}
            </div>
            <button className="walk-gold" onClick={() => run(c.handle)}>{w.run}</button>
          </li>
        ))}
      </ul>
      <p><small>{w.tokens(R.tokens.finish, R.tokens.beat, R.tokens.builder)}</small></p>
    </>
  );
}

/** What the keys do while a course is built or run; true when the key was for it. */
export function courseKey(code: string, repeat: boolean, ground: (x: number, z: number) => boolean, steering: MutableRefObject<Steering>, say: (why: string) => void): boolean {
  const p = course.play;
  if (!p) return false;
  if (p.mode === 'build') {
    const n = /^Digit([1-6])$/.exec(code)?.[1];
    if (n) pick(KINDS[Number(n) - 1]!);
    else if (code === 'KeyE') !repeat && put(ground, say);
    else if (code === 'KeyQ') !repeat && takeAway() && skySound('take');
    else return /^Key[RGTBF]$/.test(code);
    return true;
  }
  if (code === 'KeyR') {
    if (!repeat) steering.current.back = true;
    return true;
  }
  return /^Key[EQGTBF]$/.test(code);
}
function put(ground: (x: number, z: number) => boolean, say: (why: string) => void) {
  const no = place(ground);
  if (no) say(no);
  else skySound('put');
}

/** The screen of who builds or runs a course. */
export function CourseHud({ handle, world, steering, ground, note, onNote, onFocus }: {
  handle: string; world: WorldSnapshot; steering: MutableRefObject<Steering>; ground: (x: number, z: number) => boolean; note: string; onNote: (why: string) => void; onFocus: () => void;
}) {
  const play = useCourse();
  if (!play) return null;
  return play.mode === 'build'
    ? <Builder play={play} ground={ground} steering={steering} note={note} onNote={onNote} onFocus={onFocus} />
    : <Runner key={play.card?.handle ?? 'draft'} play={play} handle={handle} world={world} steering={steering} onFocus={onFocus} />;
}

function Builder({ play, ground, steering, note, onNote, onFocus }: { play: CoursePlay; ground: (x: number, z: number) => boolean; steering: MutableRefObject<Steering>; note: string; onNote: (why: string) => void; onFocus: () => void }) {
  const { t } = useLang();
  const w = t.course;
  const { pieces, rings } = play.world;
  const ready = rings.length >= R.rings[0]!;
  return (
    <>
      <div className="course-top">
        <p><b>{w.rings(rings.length)}</b> · {w.pieces(pieces.length - 1, R.pieces)}</p>
        <button className="walk-gold" disabled={!ready} onClick={() => {
          tryDraft(pieces);
          atStart(steering);
          onFocus();
        }}>{w.try}</button>
        <small role="status">{note ? w.no[note as keyof typeof w.no] : ready ? w.tryHow : w.need(R.rings[0]!)}</small>
      </div>
      <div className="course-bar" role="toolbar" aria-label={w.piecesTitle}>
        {KINDS.map((k, i) => (
          <button key={k} aria-pressed={play.kind === k} title={`${w.kinds[k]} (${i + 1})`} aria-label={w.kinds[k]} onClick={() => {
            pick(k);
            onFocus();
          }}>{ICON[k]}</button>
        ))}
        <span>{w.kinds[play.kind]}</span>
      </div>
      <div className="course-hands">
        <button className="walk-gold" onClick={() => {
          put(ground, onNote);
          onFocus();
        }}>{w.put}<kbd>E</kbd></button>
        <button onClick={() => {
          if (takeAway()) skySound('take');
          onFocus();
        }}>{w.take}<kbd>Q</kbd></button>
      </div>
    </>
  );
}

function Runner({ play, handle, world, steering, onFocus }: { play: CoursePlay; handle: string; world: WorldSnapshot; steering: MutableRefObject<Steering>; onFocus: () => void }) {
  const { t } = useLang();
  const w = t.course;
  const why = useWhy();
  const { run, card, world: made } = play;
  const [, tick] = useState(0);
  const [result, setResult] = useState<CourseResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (run.phase !== 'go') return;
    const id = setInterval(() => tick((n) => n + 1), 60);
    return () => clearInterval(id);
  }, [run.phase, run]);
  useEffect(() => {
    if (run.phase !== 'done' || !card) return;
    // On a weak line the answer may come when the next try has begun.
    let shown = true;
    api.finish<CourseResult>({ action: 'course', handle, course: card.handle, version: card.version, ms: run.ms, trace: run.trace })
      .then((r) => {
        if (!alive.current) return;
        if (shown) setResult(r);
        // The next try chases the new record.
        play.card = r.card;
        setCourses(course.list.map((c) => (c.handle === r.card.handle ? r.card : c)));
      })
      .catch((e: unknown) => alive.current && shown && setError(why(e)));
    return () => {
      shown = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.phase, run]);
  const again = () => {
    setResult(null);
    setError('');
    if (result?.ghost && card) {
      startRun(result, made.pieces);
    } else runAgain();
    atStart(steering);
    onFocus();
  };
  const edit = () => {
    build(made.pieces);
    onFocus();
  };
  const publish = async () => {
    const old = course.list.find((c) => c.handle === handle);
    if (old?.runs && !(await askConfirm(w.replaceAsk))) return;
    setBusy(true);
    setError('');
    try {
      const text = packCourse(made.pieces);
      if (!readCourse(text, islandReach(world.island.rings ?? 0))) throw new ApiError(400, 'bad_course', '');
      const v = await act<CourseView>(handle, { step: 'save', pieces: text, ms: run.ms, trace: run.trace });
      keepDraft(made.pieces);
      setCourses([v.card, ...course.list.filter((c) => c.handle !== handle)]);
      leaveCourse();
      window.dispatchEvent(new CustomEvent('tc-course', { detail: 'published' }));
      onFocus();
    } catch (e) {
      if (alive.current) setError(why(e));
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  if (run.phase === 'done')
    return (
      <section className="walk-card sky-end" aria-live="polite">
        <h3>{card ? (card.handle === handle ? w.yours : w.of(card.name)) : w.works}</h3>
        <h2>{clock(run.ms)}</h2>
        {!card && <p>{w.publishHow}</p>}
        {result && <p>{result.beat ? w.beat(result.beat) : result.best ? w.best : w.again}</p>}
        {result && result.got > 0 && <p className="sky-got">🎮 {t.isle.got(result.got)}</p>}
        {error && <p role="alert">{error}</p>}
        {result && <ol>{result.board.map((r) => <li key={r.handle} className={r.handle === handle ? 'mine' : undefined}><span>{r.name}</span><b>{clock(r.ms)}</b></li>)}</ol>}
        <div className="row">
          {card ? <button className="walk-gold" onClick={again}>{w.retry}</button> : <button className="walk-gold" disabled={busy} onClick={() => void publish()}>{w.publish}</button>}
          {card ? <button onClick={() => {
            leaveCourse();
            onFocus();
          }}>{w.enough}</button> : <button onClick={edit}>{w.goOn}</button>}
        </div>
      </section>
    );
  return (
    <>
      <div className="walk-time" data-course>
        <b>{clock(run.ms)}</b>
        <span>{run.next}/{made.rings.length}</span>
        {run.phase === 'go' && <Compass handle={handle} steering={steering} to={() => made.rings[course.play?.run.next ?? 0]} />}
        {run.phase === 'ready' && play.ghost && card?.best && <small>🏆 {card.best.name} {clock(card.best.ms)}</small>}
      </div>
      {run.phase === 'ready' && <p className="walk-hint" role="status">{card ? w.ready : w.readyDraft}</p>}
      <div className="course-hands">
        {run.phase === 'go' && <button onClick={() => {
          steering.current.back = true;
          onFocus();
        }}>{w.back}<kbd>R</kbd></button>}
        {run.phase === 'go' && <button onClick={() => {
          again();
        }}>{w.restart}</button>}
        {!card && <button onClick={edit}>{w.goOn}</button>}
      </div>
    </>
  );
}
