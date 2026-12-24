import { townNow } from '../townClock';
import type { SoloView } from '@towncoded/shared';
import { duration, useLang } from '../i18n';

/** Ready for Space or Enter without rolling the card down to the button (`ref` of the gold button). */
export const calm = (el: HTMLButtonElement | null) => el?.focus({ preventScroll: true });

/** What the games played alone have in common: the goals of the week with their tokens, and the board. */
export function SoloGoals({ goals, best }: { goals: readonly { points: number; tokens: number }[]; best: number }) {
  const { t } = useLang();
  return (
    <ul className="solo-goals">
      {goals.map((g) => (
        <li key={g.points} data-got={best >= g.points}>
          <b>{g.points}</b><span><i className="isle-coin" /> {g.tokens}</span>
          <small>{best >= g.points ? t.solo.reached : t.solo.points}</small>
        </li>
      ))}
    </ul>
  );
}
export function SoloBoard({ view, handle, name }: { view: SoloView | null; handle: string; name: string }) {
  const { t, lang } = useLang();
  if (!view) return null;
  const rows = view.board.slice(0, 5), out = view.best > 0 && !rows.some((r) => r.handle === handle), place = view.board.findIndex((r) => r.handle === handle) + 1;
  return (
    <>
      <h3>{t.solo.board} <small>{t.isle.ends(duration(view.endsAt - townNow(), lang))}</small></h3>
      {rows.length ? (
        <ol>
          {rows.map((r) => <li key={r.handle} className={r.handle === handle ? 'mine' : undefined}><span>{r.name}</span><b>{r.score}</b></li>)}
          {out && <li className="mine" value={place || view.board.length + 1}><span>{name}</span><b>{view.best}</b></li>}
        </ol>
      ) : <p>{t.solo.nobody}</p>}
    </>
  );
}
