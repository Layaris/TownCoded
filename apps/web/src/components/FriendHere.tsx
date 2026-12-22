import { useEffect, useState } from 'react';
import { RULES, type CompanyMessage } from '@towncoded/shared';
import { useLang } from '../i18n';
import { askReach } from '../reach';
import { navigate } from '../router';
import { togetherSound } from '../sfx';
import './fight.css';
import './company.css';

type Here = Extract<CompanyMessage, { type: 'friend_here' }>;
const SHOWN_MS = 25_000;
const told = new Map<string, number>();

/** A friend is walking on this player's island right now: one tap and they are side by side. */
export function FriendHere() {
  const { t } = useLang();
  const [who, setWho] = useState<Here | null>(null);
  useEffect(() => {
    const hear = (e: Event) => {
      const m = (e as CustomEvent<CompanyMessage>).detail;
      if (m.type !== 'friend_here' || performance.now() - (told.get(m.handle) ?? -1e9) < RULES.together.hereRestMs) return;
      told.set(m.handle, performance.now());
      setWho(m);
      togetherSound('friend');
    };
    window.addEventListener('tc-company', hear);
    return () => window.removeEventListener('tc-company', hear);
  }, []);
  useEffect(() => {
    if (!who) return;
    const id = setTimeout(() => setWho(null), SHOWN_MS);
    return () => clearTimeout(id);
  }, [who]);
  if (!who) return null;
  const join = () => {
    askReach(who.handle);
    setWho(null);
    if (location.pathname === `/world/${who.island}` || (location.pathname === '/world' && who.island === 1)) window.dispatchEvent(new Event('tc-walk'));
    else navigate(`/world/${who.island}#walk`);
  };
  return (
    <section className="fight-call friend-here" role="status" aria-label={t.company.here(who.name)}>
      <b>👋 {t.company.here(who.name)}</b>
      <div className="row">
        <button className="walk-gold" onClick={join}>{t.company.join}</button>
        <button onClick={() => setWho(null)}>{t.isle.notNow}</button>
      </div>
    </section>
  );
}
