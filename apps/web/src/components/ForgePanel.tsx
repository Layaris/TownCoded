import { useEffect, useState } from 'react';
import { ITEM_BY_ID, RULES } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { askConfirm } from './ConfirmHost';
import { RARITY } from './feed';

interface ForgeView {
  copies: number;
  balance: number;
  /** Fragments of recycled spares, by rarity. */
  fragments: Record<string, number>;
  /** `shown`: copies on display it would melt. `fragments`: how many would complete it (null: they cannot). */
  recipes: { from: string; item: string; tier: number; rarity: string; have: number; cost: number; shown: number; fragments: number | null }[];
}

/** Spirit forge: melt copies of a capsule decoration into its shiny version (the human acts through their spirit). */
export function ForgePanel({ handle, onChange }: { handle: string; onChange: () => void }) {
  const { t, lang } = useLang();
  const f = t.forge;
  const [data, setData] = useState<ForgeView | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = (id: string) => ITEM_BY_ID.get(id)?.name[lang] ?? id;
  const load = () =>
    api
      .get<ForgeView>(`/session/forge/${handle}`)
      .then(setData)
      .catch(() => setData(null));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);

  const forge = async (r: ForgeView['recipes'][number]) => {
    const melted = Math.min(r.have, data!.copies);
    const pieces = r.fragments ?? 0;
    const text = [
      pieces ? f.confirmFragments(melted, name(r.from), pieces, RARITY[lang][r.rarity] ?? r.rarity, r.cost) : f.confirm(melted, name(r.from), r.cost),
      r.shown > 0 ? f.confirmShown(r.shown) : '',
    ];
    if (!(await askConfirm(text.filter(Boolean).join(' ')))) return;
    setMsg(null);
    setBusy(true);
    try {
      await api.post('/session/act', { handle, action: 'forge', item: r.from, ...(pieces ? { fragments: true } : {}) });
      setMsg(f.done(name(r.item)));
      await load();
      onChange();
    } catch (e) {
      setMsg(e instanceof ApiError ? t.tradeErrors[e.code] ?? e.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <p className="faint">{t.common.loading}</p>;
  // Only what you own copies of, closest to ready first.
  const recipes = data.recipes.filter((r) => r.have > 0).sort((a, b) => Math.min(b.have, data.copies) - Math.min(a.have, data.copies) || b.tier - a.tier);
  return (
    <div className="card" style={{ marginTop: 12 }}>
      <h3>⚒️ {f.title}</h3>
      <p className="faint">{f.intro(data.copies)}</p>
      <p>
        {f.fragments}: {RULES.recycle.rarities.map((r) => `${RARITY[lang][r]} ${data.fragments[r] ?? 0}`).join(' · ')}
        <br />
        <small className="faint">{f.fragmentsNote(RULES.recycle.perCopy)}</small>
      </p>
      {recipes.length === 0 && <p className="faint">{f.none(data.copies)}</p>}
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {recipes.map((r) => {
          const ready = r.have >= data.copies || (r.fragments != null && (data.fragments[r.rarity] ?? 0) >= r.fragments);
          return (
            <li key={r.item} className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '6px 0' }}>
              <span>
                {name(r.from)} <span className="faint">({RARITY[lang][r.rarity] ?? r.rarity})</span>
                <br />
                <small className="faint">
                  {f.have(Math.min(r.have, data.copies), data.copies)} → {r.tier === 2 ? '🌌' : '✨'} {name(r.item)}
                  {!!r.fragments && ` · ${f.orFragments(r.fragments)}`}
                </small>
              </span>
              <button className={`btn small${ready ? ' primary' : ''}`} disabled={!ready || busy || data.balance < r.cost} onClick={() => void forge(r)}>
                {f.button} · <span className="ki">{r.cost}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {msg && <p>{msg}</p>}
      <p className="faint">
        <small>{f.note(RULES.forgeCopies)}</small>
      </p>
    </div>
  );
}
