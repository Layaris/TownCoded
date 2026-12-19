import { RelicArt } from './RelicArt';
import { useState } from 'react';
import { RELICS, ALBUM_BY_ID, CROPS, FISH, HYBRIDS, RULES, cultivar, type CoastView, type Recipe } from '@towncoded/shared';
import { ApiError } from '../api';
import { duration, useLang } from '../i18n';
import { graphicsAssets } from '../three/graphics';
import './coast.css';

const art = (id: string) => `${graphicsAssets}/immagini-album/${id}.png`;
export function measures(grams: number, mm: number, lang: string) {
  const number = (n: number) => n.toLocaleString(lang, { maximumFractionDigits: 2 });
  return `${grams < 1000 ? grams + ' g' : number(grams / 1000) + ' kg'} · ${number(mm / 10)} cm`;
}

type Props = {
  coast: CoastView;
  pantry: Record<string, number>;
  now: number;
  post: (body: Record<string, unknown>) => Promise<unknown>;
  refresh: () => Promise<void>;
};

export function CoastPanel({ coast, pantry, now, post, refresh }: Props) {
  const { t, lang } = useLang();
  const c = t.coast;
  const [tab, setTab] = useState<'museum' | 'greenhouse' | 'kitchen'>();
  const [pair, setPair] = useState(['', '']);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const crops = CROPS.filter(x => pantry[x.id]);
  const first = crops.find(x => x.id === pair[0])?.id ?? crops[0]?.id ?? '';
  const others = crops.filter(x => x.id !== first);
  const second = others.find(x => x.id === pair[1])?.id ?? others[0]?.id ?? '';
  const variety = cultivar(first, second);
  const { net, growing, museum } = coast;
  const hybrids = HYBRIDS.filter(h => coast.hybrids[h]);
  const hybrid = hybrids.find(h => h === chosen) ?? hybrids[0];
  const act = async (step: string, one?: string, two?: string) => {
    setBusy(true);
    setFeedback('');
    try {
      if (step === 'refresh') await refresh();
      else {
        await post({ action: 'coast', step, first: one, second: two });
        setFeedback(c.success);
      }
    } catch (e) {
      setFeedback(e instanceof ApiError ? t.tradeErrors[e.code] ?? t.common.error : t.common.error);
      await refresh();
    } finally {
      setBusy(false);
    }
  };
  const cropSelect = (index: 0 | 1) => (
    <select aria-label={index ? c.secondCrop : c.firstCrop} value={index ? second : first}
      onChange={e => setPair(index ? [first, e.target.value] : [e.target.value, second])}>
      {(index ? others : crops).map(x => <option value={x.id} key={x.id}>{x.name[lang]} ×{pantry[x.id]}</option>)}
    </select>
  );
  const metrics = [[c.fish, net.fish, RULES.islandNet.fish], [c.crews, net.owners, RULES.islandNet.owners]] as const;
  return <section className="panel coast">
    <header>
      <img src={art('koi')} alt="" width="56" height="56" loading="lazy" />
      <div><b>{c.title}</b><small>{c.yours} · {net.mine}</small></div>
      <button className="btn small" disabled={busy} onClick={() => void act('refresh')}>{c.reload}</button>
    </header>
    <div className="coast-pair">
      {metrics.map(([text, n, goal]) => <label key={text}>{text} <strong>{n}/{goal}</strong>
        <progress value={Math.min(goal, n)} max={goal} /></label>)}
    </div>
    <p>{net.complete ? net.mine ? c.done : c.join : c.goal}</p>
    <nav>
      {(['museum','greenhouse','kitchen'] as const).map(id =>
        <button key={id} aria-expanded={tab === id} onClick={() => { setFeedback(''); setTab(tab === id ? undefined : id); }}>
          {c[id]}<small>{id === 'museum' ? museum.length + '/' + FISH.length :
            id === 'greenhouse' ? growing ? now >= growing.readyAt ? c.pick : duration(growing.readyAt - now, lang) : coast.varieties.length + '/' + HYBRIDS.length :
            c.portions + ' · ' + coast.portions}</small>
        </button>)}
    </nav>
    {tab === 'museum' && <>
      <p>{c.museumHint}</p>
      <details>
        <summary>{t.mementos.room} · {coast.relics.length}/{Object.values(RELICS).flat().length}</summary>
        <p>{t.mementos.hint}</p>
        {Object.values(RELICS).flat().map(id => {
          const exhibit = coast.relics.find(row => row.relic === id);
          const known = !!coast.voyages.finds[id];
          return <article key={id}>
            <div className="coast-case"><RelicArt id={id} locked={!exhibit && !known}/><b>{t.voyages[id][0]}</b></div>
            {exhibit ? <>
              <small>{t.mementos.donor} @{exhibit.donor} · {new Date(exhibit.at).toLocaleDateString(lang)}</small>
              <p>{t.voyages[id][1]}</p>
            </> : known ? <button className="btn small" disabled={busy} onClick={() => void act('donate', id)}>{t.mementos.donate}</button>
              : <small>{t.voyages.unavailable}</small>}
          </article>;
        })}
      </details>
      {!museum.length && <p>{c.empty}</p>}
      {museum.map(m => {
        const mine = coast.records[m.species];
        return <article key={m.species} className="coast-case">
          <img src={art(m.species)} alt="" width="70" height="70" loading="lazy" />
          <div><b>{ALBUM_BY_ID.get(m.species)?.name[lang]}</b>
            <small>{c.first} @{m.first} · {new Date(m.discovered).toLocaleDateString(lang)}</small>
            <strong>{measures(m.grams, m.mm, lang)}</strong>
            <small>{c.best} · @{m.best}</small>
            {mine && <small>{c.mine} · {measures(mine.grams, mine.mm, lang)}</small>}
          </div>
        </article>;
      })}
    </>}
    {tab === 'greenhouse' && <>
      <p>{c.grow}</p>
      <div className="coast-pot">
        {(growing ? [growing.first, growing.second] : [first, second]).filter(Boolean).map(id =>
          <img key={id} width="54" height="54" alt={ALBUM_BY_ID.get(id)?.name[lang]} src={art(id)} />)}
        <b>{growing ? c[growing.hybrid] : variety ? c[variety] : c.need}</b>
      </div>
      {growing ? <>
        <progress max={RULES.greenhouseHours * 3600000} value={Math.max(0, RULES.greenhouseHours * 3600000 - (growing.readyAt - now))} aria-label={c.greenhouse} />
        <button className="btn primary" disabled={busy || growing.readyAt > now} onClick={() => void act('pick')}>
          {growing.readyAt > now ? duration(growing.readyAt - now, lang) : c.pick}
        </button>
      </> : variety && <>
        <div className="coast-pair">{cropSelect(0)}{cropSelect(1)}</div>
        <button className="btn primary" disabled={busy} onClick={() => void act('cross', first, second)}>{c.cross} · {RULES.greenhouseHours} h</button>
      </>}
      <p>{c.herbs} · {coast.varieties.length}/{HYBRIDS.length}</p>
      {HYBRIDS.map(h => <small key={h}>{coast.varieties.includes(h) ? '✓' : '○'} {c[h]} ×{coast.hybrids[h] ?? 0}</small>)}
    </>}
    {tab === 'kitchen' && <>
      <p>{c.kitchenHint}</p>
      <b>{c.fish} ×{coast.fish} · {c.portions} ×{coast.portions}</b>
      {(Object.keys(RULES.recipes) as Recipe[]).map(id => {
        const recipe = RULES.recipes[id];
        const locked = id === 'matsuri' && (!net.complete || !net.mine);
        return <article key={id}>
          <b>{c[id]}</b><small>{c.cooked} ×{coast.dishes[id] ?? 0}</small>
          <p>{c.fish} ×{recipe.fish}{recipe.crops ? ' + ' + c.crop : recipe.hybrid ? ' + ' + c.hybrid : ''} → {c.portions} ×{recipe.portions}</p>
          {locked && <small>{net.complete ? c.join : c.goal}</small>}
          {!!recipe.crops && first && cropSelect(0)}
          {!!recipe.hybrid && hybrid && <select aria-label={c.hybrid} value={hybrid} onChange={e => setChosen(e.target.value)}>
            {hybrids.map(h => <option key={h} value={h}>{c[h]} ×{coast.hybrids[h]}</option>)}
          </select>}
          <button className="btn small primary" disabled={busy || locked || coast.fish < recipe.fish || !!recipe.crops && !first || !!recipe.hybrid && !hybrid}
            onClick={() => void act('cook', id, recipe.crops ? first : hybrid)}>{c.cook} · {c[id]}</button>
        </article>;
      })}
    </>}
    {feedback && <p role="status">{feedback}</p>}
  </section>;
}
