import { BAIT_NAMES, CROPS, WORKSHOP_NAMES } from '@towncoded/shared';
import { useLang } from '../i18n';
import type { Crane } from '../three/crane';
import './shore.css';

/** What the walking screen says of the paper crane: it is coming, where the parcel is, what was inside. */
export function CraneCard({ crane }: { crane: Crane }) {
  const { t, lang } = useLang();
  const w = t.crane, { gift } = crane;
  if (crane.phase === 'fly') return <p className="walk-hint crane-hint" role="status">{w.coming}</p>;
  if (crane.phase !== 'open' || gift === undefined) return null;
  if (!gift) return <p className="walk-hint" role="status">{w.gone}</p>;
  const crop = gift.kind === 'crop' && CROPS.find((c) => c.id === gift.crop);
  return (
    <section className="walk-card shore-caught" data-tier={2} role="status">
      <small>{w.from}</small>
      <h2>{w.title}</h2>
      <p>
        <b>
          {gift.kind === 'tokens' ? t.isle.got(gift.n)
            : gift.kind === 'bait' ? `${BAIT_NAMES[gift.bait].icon} ${gift.n} × ${BAIT_NAMES[gift.bait][lang]}`
              : gift.kind === 'pieces' ? `📦 ${w.pieces(gift.n, WORKSHOP_NAMES[gift.trade]?.[lang] ?? gift.trade)}`
                : crop && `${crop.icon} ${gift.n > 1 ? `${gift.n} × ` : ''}${crop.name[lang]}`}
        </b>
      </p>
    </section>
  );
}
