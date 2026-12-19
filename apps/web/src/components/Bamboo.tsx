import { useEffect, useState } from 'react';
import { FAN, LAMP, LESSONS, traceSpark, type Bends, type Exhibit, type Track } from '@towncoded/shared';
import { api, ApiError, type SessionInfo } from '../api';
import { useLang } from '../i18n';
import { play } from '../sfx';
import { useReducedMotion } from '../three/useReducedMotion';
import { BambooTable } from '../three/BambooTable';
import './atelier.css';

type Mode = 'study' | 'make' | 'visit';
type Tool = 'bend' | 'bell' | 'rock' | 'erase';
const cells = Array.from({ length: 16 }, (_, i) => i);
const coord = (i: number) => 'ABCD'[i % 4]! + (1 + Math.floor(i / 4));

export default function Bamboo({
  handle,
  mine,
  visitor,
  exhibit,
  grove,
  onChange,
}: {
  grove: boolean;
  handle: string;
  mine: boolean;
  visitor?: string | null;
  exhibit?: Exhibit;
  onChange: () => void;
}) {
  const it = useLang().lang === 'it';
  const tr = (a: string, b: string) => (it ? a : b);
  const still = useReducedMotion();
  const [board, setBoard] = useState(exhibit);
  const [mode, setMode] = useState<Mode>(board ? 'visit' : 'study');
  const [lesson, setLesson] = useState(0);
  const [custom, setCustom] = useState<Track>({ bells: [], rocks: [] });
  const [tool, choose] = useState<Tool>('bend');
  const [bends, setBends] = useState<Bends>({});
  const [undo, remember] = useState<{ bends: Bends; custom: Track }[]>([]);
  const [busy, setBusy] = useState(false);
  const [run, show] = useState<ReturnType<typeof traceSpark>>();
  const [step, tick] = useState(0);
  const [note, say] = useState('');
  const track = mode === 'make' ? custom : mode === 'visit' && board ? board : LESSONS[lesson]!;
  const running = !!run && step < run.path.length;
  const won = run?.won && !running;
  const current = run?.path[step];
  const names = { bend: tr('Curva', 'Bend'), bell: tr('Campana', 'Bell'), rock: tr('Roccia', 'Rock'), erase: tr('Cancella', 'Erase') };
  useEffect(() => {
    if (!running) return;
    if (current != null && track.bells.includes(current)) play('lantern');
    const timer = window.setTimeout(() => tick((n) => n + 1), 260);
    return () => window.clearTimeout(timer);
  }, [running, current, track]);

  function stop() {
    show(undefined);
    tick(0);
    say('');
  }
  function reset(next: Mode) {
    stop();
    setMode(next);
    setBends({});
    remember([]);
    choose('bend');
  }
  function test(path = bends) {
    if (!track.bells.length) return say(tr('Metti almeno una campana.', 'Place at least one bell.'));
    const result = traceSpark(track, path);
    say('');
    show(result);
    tick(still ? result.path.length : 0);
  }
  function edit(i: number) {
    if (i === FAN || i === LAMP || busy || running) return;
    stop();
    const fixed = track.rocks.includes(i) || track.bells.includes(i);
    if (fixed && mode !== 'make') return;
    const next = { ...bends };
    const bells = track.bells.filter((n) => n !== i);
    const rocks = track.rocks.filter((n) => n !== i);
    delete next[i];
    if (tool === 'bend') {
      if (!bends[i]) next[i] = -1;
      else if (bends[i] === -1) next[i] = 1;
    }
    if (tool === 'bell' && !track.bells.includes(i)) {
      if (bells.length >= 3) return say(tr('Massimo tre campane.', 'Up to three bells.'));
      bells.push(i);
    }
    if (tool === 'rock' && !track.rocks.includes(i)) {
      if (rocks.length >= 5) return say(tr('Massimo cinque rocce.', 'Up to five rocks.'));
      rocks.push(i);
    }
    remember([...undo.slice(-29), { bends, custom }]);
    if (mode === 'make') setCustom({ bells, rocks });
    setBends(next);
  }

  async function save(action: 'publish' | 'takeDown' | 'challenge' | 'replay') {
    if (busy || running) return;
    setBusy(true);
    try {
      let actor = mine ? handle : visitor;
      if (!actor) {
        const session = await api.get<SessionInfo | { signedIn: false }>('/session');
        actor = 'agents' in session ? session.agents.find((a) => !a.revoked)?.handle : undefined;
      }
      if (!actor) return say(tr('Accedi per inviare il percorso.', 'Sign in to submit the route.'));
      const response = await api.post<{ board: Exhibit | null; saved?: boolean; reply?: Bends }>('/session/act', {
        handle: actor,
        target: handle,
        action: 'studio',
        step: action,
        value: { id: board?.id, track: custom, bends },
      });
      setBoard(response.board ?? undefined);
      if (action === 'replay' && response.reply && response.board) {
        reset('visit');
        setBends(response.reply);
        const result = traceSpark(response.board, response.reply);
        show(result);
        tick(still ? result.path.length : 0);
        return;
      }
      if (action === 'challenge') {
        say(
          response.saved
            ? tr('Nuova soluzione consegnata!', 'New solution delivered!')
            : tr('Percorso valido. Il record resta invariato.', 'Valid route. The record stands.'),
        );
      } else {
        reset(response.board ? 'visit' : 'study');
        say(
          response.board
            ? tr('Pista esposta! I visitatori iniziano senza curve.', 'On display! Visitors start with no bends.')
            : tr('Pista ritirata.', 'Track removed.'),
        );
        onChange();
      }
    } catch (e) {
      say(
        e instanceof ApiError && e.code === 'changed_track'
          ? tr('Pista cambiata. Riapri la casa.', 'The track changed. Reopen the house.')
          : tr('Operazione non riuscita. Riprova.', 'Could not save. Try again.'),
      );
    } finally {
      setBusy(false);
    }
  }
  const piece = (i: number) =>
    i === FAN
      ? tr('Ventaglio', 'Fan')
      : i === LAMP
        ? tr('Lanterna', 'Lantern')
        : track.bells.includes(i)
          ? names.bell + ' ' + (track.bells.indexOf(i) + 1)
          : track.rocks.includes(i)
            ? names.rock
            : bends[i] === 1
              ? tr('Destra', 'Right')
              : bends[i] === -1
                ? tr('Sinistra', 'Left')
                : tr('Libero', 'Empty');
  return (
    <div className="bamboo stack">
      <div className="atelier-row">
        <button className="btn small" disabled={busy} aria-pressed={mode === 'study'} onClick={() => reset('study')}>
          {tr('Allenamento', 'Practice')}
        </button>
        {board && (
          <button className="btn small" disabled={busy} aria-pressed={mode === 'visit'} onClick={() => reset('visit')}>
            {tr('Sfida della casa', 'Home challenge')}
          </button>
        )}
        {mine && (
          <button className="btn small" disabled={busy} aria-pressed={mode === 'make'} onClick={() => reset('make')}>
            {tr('Crea pista', 'Build track')}
          </button>
        )}
      </div>
      {mode === 'study' && (
        <div className="atelier-row">
          {LESSONS.map((_, i) => (
            <button
              key={i}
              className="btn small"
              aria-pressed={i === lesson}
              onClick={() => {
                reset('study');
                setLesson(i);
              }}
            >
              {tr('Pista', 'Track')} {i + 1}
            </button>
          ))}
        </div>
      )}
      {mode === 'visit' && board && (
        <b>
          {tr('Record', 'Best')} · {board.best} {tr('curve', 'bends')}
        </b>
      )}
      <small>
        {tr(
          'Il ventaglio soffia verso destra. Tocca una casella per girare a sinistra, di nuovo per la destra, una terza volta per liberarla. Suona le campane in ordine e raggiungi la lanterna senza incrociare la scia.',
          'The fan blows right. Tap a tile to turn left, again for right, once more to clear it. Ring the bells in order and reach the lamp without crossing the trail.',
        )}
      </small>
      {mode === 'make' && (
        <div className="atelier-row">
          {(Object.keys(names) as Tool[]).map((id) => (
            <button className="btn small" key={id} aria-pressed={tool === id} onClick={() => choose(id)}>
              {names[id]}
            </button>
          ))}
        </div>
      )}
      <div className="bamboo-grid">
        <BambooTable grove={grove} track={track} bends={bends} lit={!!won} />
        {cells.map((i) => {
          const visited = run?.path.slice(0, step + 1).includes(i);
          return (
            <button
              key={i}
              type="button"
              aria-label={coord(i) + ' · ' + piece(i)}
              title={piece(i)}
              disabled={busy || running}
              onClick={() => edit(i)}
              data-seen={visited}
              data-spark={i === current}
            >
              <span>
                {i === FAN
                  ? '→'
                  : i === LAMP
                    ? '✦'
                    : track.bells.includes(i)
                      ? track.bells.indexOf(i) + 1
                      : track.rocks.includes(i)
                        ? '◆'
                        : bends[i] === 1
                          ? '↷'
                          : bends[i] === -1
                            ? '↶'
                            : ''}
              </span>
            </button>
          );
        })}
      </div>
      <div className="atelier-row">
        <button className="btn primary" disabled={busy || running} onClick={() => test()}>
          {tr('Soffia', 'Blow')}
        </button>
        <button
          className="btn small"
          disabled={!undo.length || busy}
          onClick={() => {
            const prev = undo.at(-1)!;
            stop();
            setCustom(prev.custom);
            setBends(prev.bends);
            remember(undo.slice(0, -1));
          }}
        >
          {tr('Annulla', 'Undo')}
        </button>
        <button className="btn small" disabled={busy} onClick={() => reset(mode)}>
          {tr('Togli curve', 'Clear bends')}
        </button>
      </div>
      <small role="status">
        {note ||
          (run && !running
            ? won
              ? tr('Lanterna accesa!', 'Lamp lit!') + ' · ' + run.path.filter((n) => bends[n]).length + ' ' + tr('curve', 'bends')
              : tr('La scintilla si è spenta. Segui la scia e riprova.', 'The spark went out. Follow the trail and try again.')
            : tr('Nessun costo in Ki.', 'No Ki required.'))}
      </small>
      <div className="atelier-row">
        {mode === 'make' && won && (
          <button disabled={busy} className="btn primary" onClick={() => save('publish')}>
            {board ? tr('Sostituisci pista e record', 'Replace track and record') : tr('Esponi in casa', 'Display at home')}
          </button>
        )}
        {mode === 'visit' && !mine && won && !note && (
          <button disabled={busy} className="btn primary" onClick={() => save('challenge')}>
            {tr('Invia soluzione', 'Send solution')}
          </button>
        )}
        {mode === 'visit' && mine && (
          <>
            <button className="btn small" disabled={busy || running} onClick={() => save('replay')}>
              {tr('Rivedi il record', 'Replay best')}
            </button>
            <button className="btn small" disabled={busy || running} onClick={() => save('takeDown')}>
              {tr('Ritira pista', 'Remove track')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
