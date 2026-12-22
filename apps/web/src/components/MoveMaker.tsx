import { useState } from 'react';
import { MOVE_SHAPES, MOVE_VOICES, RULES, fightLevel, packMove, readMoveLook, type FightGrowth, type MoveShape, type OwnMove } from '@towncoded/shared';
import { useLang } from '../i18n';
import { play, specialSound } from '../sfx';
import { MOVE_COLORS, specialFor } from '../three/fightStyles';
import { fightAct } from './FightStyles';

/** A small drawing of each shape, in the colours chosen. */
function Shape({ of }: { of: MoveShape }) {
  return (
    <svg viewBox="0 0 320 92" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="move-heart"><stop offset="0" stopColor="#fff" /><stop offset=".35" stopColor="var(--c1)" /><stop offset=".7" stopColor="var(--c2)" /><stop offset="1" stopColor="var(--c3)" stopOpacity="0" /></radialGradient>
        <linearGradient id="move-fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--c2)" stopOpacity="0" /><stop offset="1" stopColor="var(--c1)" /></linearGradient>
      </defs>
      {of === 'ray' && <><rect x="52" y="28" width="280" height="36" rx="18" fill="var(--c2)" opacity=".75" /><rect x="52" y="38" width="280" height="16" rx="8" fill="var(--c1)" /><circle cx="54" cy="46" r="36" fill="url(#move-heart)" /></>}
      {of === 'orb' && <><circle cx="160" cy="46" r="62" fill="url(#move-heart)" /><ellipse cx="160" cy="46" rx="70" ry="15" fill="none" stroke="var(--c1)" strokeWidth="2" transform="rotate(-14 160 46)" /></>}
      {of === 'wave' && <><path d="M-10 92C40 92 60 14 128 12c44-2 58 30 38 44 4-22-24-24-34-8-14 22 20 44 60 44Z" fill="var(--c2)" /><path d="M-10 92C40 92 60 14 128 12c44-2 58 30 38 44" fill="none" stroke="var(--c1)" strokeWidth="7" strokeLinecap="round" /><path d="M150 92c40 0 56-54 104-54 32 0 40 22 26 32 0-16-20-16-26-4-8 16 20 26 70 26Z" fill="var(--c2)" opacity=".7" /></>}
      {of === 'rain' && Array.from({ length: 17 }, (_, i) => <path key={i} d={`M${12 + i * 19} ${-20 + ((i * 37) % 42)}l3 46-3 12-3-12Z`} fill="url(#move-fall)" />)}
    </svg>
  );
}

/** Makes one's own special: shape, colour and sound, each heard and seen before it is kept. */
export function MoveMaker({ handle, mine, onWear }: { handle: string; mine: FightGrowth; onWear: (g: FightGrowth) => void }) {
  const { t, lang } = useLang();
  const w = t.fight.move;
  const level = fightLevel(mine.xp), kept = readMoveLook(mine.move);
  const [pick, setPick] = useState<OwnMove>(kept ?? { shape: 'ray', color: 0, voice: 'sun' });
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const c = MOVE_COLORS[pick.color]!, same = !!kept && packMove(kept) === packMove(pick);
  const wear = async (move: string | null) => {
    setBusy(true);
    setError(false);
    try {
      onWear((await fightAct<{ mine: FightGrowth }>(handle, { step: 'move', move })).mine);
      play('mission');
    } catch {
      setError(true);
    }
    setBusy(false);
  };
  const need = (n: number) => n > level && <small>🔒 {t.fight.styles.level(n)}</small>;
  return (
    <div className="move-maker" style={{ ['--c1' as string]: c.light, ['--c2' as string]: c.color, ['--c3' as string]: c.dark }}>
      <p>{w.intro}</p>
      <div className="move-stage"><Shape of={pick.shape} /><b>{specialFor({ aura: null, move: packMove(pick) }).name[lang]}</b></div>
      <ul className="move-row" aria-label={w.shape}>
        {MOVE_SHAPES.map((shape) => <li key={shape}><button aria-pressed={pick.shape === shape} disabled={RULES.fight.move.shapes[shape] > level} onClick={() => setPick({ ...pick, shape })}>{w.shapes[shape]}{need(RULES.fight.move.shapes[shape])}</button></li>)}
      </ul>
      <ul className="move-row move-colors" aria-label={w.color}>
        {MOVE_COLORS.map((x, color) => (
          <li key={x.en}><button aria-label={x[lang]} title={x[lang]} aria-pressed={pick.color === color} disabled={RULES.fight.move.colors[color]! > level} onClick={() => setPick({ ...pick, color })}>
            <i style={{ ['--c1' as string]: x.light, ['--c2' as string]: x.color, ['--c3' as string]: x.dark }} />{RULES.fight.move.colors[color]! > level && <small>🔒 {RULES.fight.move.colors[color]}</small>}
          </button></li>
        ))}
      </ul>
      <ul className="move-row" aria-label={w.voice}>
        {MOVE_VOICES.map((voice) => <li key={voice}><button aria-pressed={pick.voice === voice} onClick={() => {
          setPick({ ...pick, voice });
          specialSound({ kind: voice }, 0.8);
        }}>{w.voices[voice]}</button></li>)}
      </ul>
      <div className="row">
        <button className="walk-gold" disabled={busy || same} onClick={() => void wear(packMove(pick))}>{same ? w.inUse : w.use}</button>
        {kept && <button disabled={busy} onClick={() => void wear(null)}>{w.back}</button>}
      </div>
      {error && <p role="alert">{t.common.error}</p>}
      <p><small>{w.fair}</small></p>
    </div>
  );
}
