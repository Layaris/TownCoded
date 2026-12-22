import { type ReactNode, useState } from 'react';
import { FIGHT_STYLES, RULES, fightLevel, styleLevel, type FightGrowth, type FightStyle } from '@towncoded/shared';
import { api } from '../api';
import { useLang } from '../i18n';
import { play } from '../sfx';

const ICONS: Record<FightStyle, ReactNode> = {
  fists: <><path d="M7 11V7.5a1.6 1.6 0 0 1 3.2 0V10M10.2 9V6.3a1.6 1.6 0 0 1 3.2 0V10M13.4 9.5V7a1.6 1.6 0 0 1 3.2 0v5.5" /><path d="M16.6 11.5c1.8-.6 2.4.6 2 2-.7 3.4-2.6 6-6.4 6-3.6 0-5.9-2.3-5.9-5.6V11a1.5 1.5 0 0 1 3 0v2" /></>,
  bokken: <><path d="M4 20 8.2 15.8M7 13.8l3.2 3.2" /><path d="M9.6 14.4C14 10.4 18 6.6 20.4 3.4c-.4 4.2-4.2 8.6-9.4 12.4" /></>,
  fan: <><path d="M12 20 2.8 11.4a13 13 0 0 1 18.4 0Z" /><path d="M12 20 7.6 8.8M12 20l4.4-11.2M12 20V7.6" /><path d="M7.6 15.9a6.2 6.2 0 0 1 8.8 0" /></>,
  spear: <><path d="M3.5 20.5 14.6 9.4" /><path d="M20.6 3.4 19 9.6l-4.4-.2-.2-4.4Z" /><path d="M12.6 8.2 15.8 11.4M11 13l1.6 2.6M11 13l-2.6-1.6" /></>,
  beads: <><circle cx="12" cy="10" r="6.4" strokeDasharray="1.2 2.15" strokeWidth="3.4" /><path d="M12 16.8v1.6M10.4 21.6l1.6-3.2 1.6 3.2" /></>,
};
export const StyleIcon = ({ of }: { of: FightStyle }) => <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[of]}</svg>;

export const fightAct = <T,>(handle: string, body: Record<string, unknown>) => api.post<T>('/session/act', { action: 'fight', handle, ...body });
export const wearStyle = async (handle: string, style: FightStyle) => (await fightAct<{ mine: FightGrowth }>(handle, { step: 'style', style })).mine;

/** Level and how far the next one is. */
export function Growth({ xp }: { xp: number }) {
  const { t } = useLang();
  const w = t.fight.styles;
  const levels = RULES.fight.growth.levels;
  const level = fightLevel(xp);
  const from = levels[level - 1]!, to = levels[level];
  return (
    <div className="fight-growth">
      <b>{w.level(level)}</b>
      <span role="progressbar" aria-label={w.level(level)} aria-valuemin={from} aria-valuemax={to ?? from} aria-valuenow={xp}><i style={{ width: `${to == null ? 100 : ((xp - from) / (to - from)) * 100}%` }} /></span>
      <small>{to == null ? w.top : w.next(to - xp)}</small>
    </div>
  );
}

/** The five styles: the ones unlocked can be worn with a tap, the others say when they come. */
export function StylePicker({ handle, mine, onWear }: { handle: string; mine: FightGrowth; onWear: (g: FightGrowth) => void }) {
  const { t } = useLang();
  const w = t.fight.styles;
  const [error, setError] = useState(false);
  const level = fightLevel(mine.xp);
  const wear = async (style: FightStyle) => {
    setError(false);
    try {
      onWear(await wearStyle(handle, style));
      play('mission');
    } catch {
      setError(true);
    }
  };
  return (
    <>
      <Growth xp={mine.xp} />
      <ul className="fight-styles">
        {FIGHT_STYLES.map((s) => {
          const locked = styleLevel(s) > level;
          return (
            <li key={s}>
              <button aria-pressed={mine.style === s} disabled={locked} onClick={() => mine.style !== s && void wear(s)}>
                <StyleIcon of={s} />
                <span>{w.names[s]}</span>
                {locked && <small>🔒 {w.level(styleLevel(s))}</small>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="fight-style-how">{error ? t.common.error : w.how[mine.style]}</p>
      <p><small>{w.fair}</small></p>
    </>
  );
}
