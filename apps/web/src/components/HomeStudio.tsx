import { useState, type MutableRefObject } from 'react';
import { RULES, LAMPS, PAINTS, ZEN, type HouseStyle, type StudioView } from '@towncoded/shared';
import { api, ApiError } from '../api';
import { useLang } from '../i18n';
import { askConfirm } from './ConfirmHost';
import { GameIcon } from './GameIcon';

export type Shutter = MutableRefObject<(() => string) | null>;

export function HomeStudio({ handle, data, load, onPurchase }: { onPurchase?: () => void; handle: string; data: StudioView; load: () => void }) {
  const { t } = useLang();
  const s = t.studio;
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (step: 'save' | 'restore' | 'style', index?: number, option?: keyof HouseStyle, value?: string) => {
    const purchase = step === 'style' && option === 'paint' && value === 'gold' && !data.gold;
    if (purchase && !(await askConfirm(t.mementos.confirm))) return;
    if (step === 'restore' && !(await askConfirm(s.confirm))) return;
    if (step === 'save' && data.saved.includes(index!) && !(await askConfirm(s.replace))) return;
    setBusy(true);
    setMessage('');
    try {
      await api.post('/session/act', { action: 'studio', handle, step, index, option, value, price: purchase ? RULES.goldFacade : undefined });
      load();
      if (purchase) onPurchase?.();
      setMessage(s.done);
    } catch (e) {
      setMessage(e instanceof ApiError ? t.tradeErrors[e.code] ?? t.common.error : t.common.error);
    } finally { setBusy(false); }
  };
  return <details className="home-studio">
    <summary><GameIcon name="rooms" /> {s.title}</summary>
    {(['lamp','paint','zen'] as const).map(option => {
      const choices = option === 'lamp' ? LAMPS : option === 'zen' ? ZEN : Object.keys(PAINTS) as (keyof typeof PAINTS)[];
      return <label key={option}>
        {s[option]}
        <select className="input" disabled={busy} value={data.style[option]} onChange={e => void save('style',undefined,option,e.target.value)}>
          {choices.map(key => <option key={key} value={key}>{key === 'gold' ? t.mementos.gold + (data.gold ? '' : ` · ${RULES.goldFacade} Ki`) : s[key]}</option>)}
        </select>
      </label>;
    })}
    <p>{s.tip}</p>
    {[1,2].map(n => <div key={n} className="row" style={{ flexWrap:'wrap', gap:6 }}>
      <b>{s.layout} {n}</b>
      <button className="btn small" disabled={busy} onClick={() => void save('save',n)}>{s.save}</button>
      <button className="btn small" disabled={busy || !data.saved.includes(n)} onClick={() => void save('restore',n)}>{s.restore}</button>
    </div>)}
    {message && <small role="status">{message}</small>}
  </details>;
}

type Photo = { at: number; src: string };
export function HomePhotos({ handle, shutter }: { handle: string; shutter: Shutter }) {
  const { t: { studio: s }, lang } = useLang();
  const key = 'tc_home_album_' + handle;
  const [album, setAlbum] = useState<Photo[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(stored) ? stored.filter(p => typeof p?.at === 'number' && typeof p.src === 'string' && p.src.startsWith('data:image/jpeg;base64,')).slice(0,6) : [];
    } catch { return []; }
  });
  const [message, setMessage] = useState('');
  const update = (photos: Photo[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(photos));
      setAlbum(photos);
      setMessage('');
    } catch { setMessage(s.unavailable); }
  };
  const snap = () => {
    if (album.length >= 6) return setMessage(s.full);
    try {
      const src = shutter.current?.();
      if (src?.startsWith('data:image/jpeg;base64,')) update([{ at: Date.now(), src }, ...album]);
      else setMessage(s.unavailable);
    } catch { setMessage(s.unavailable); }
  };
  return <details className="home-studio">
    <summary><GameIcon name="preview"/> {s.photos} · {album.length}/6</summary>
    <p>{s.local}</p>
    <button className="btn small" onClick={snap}>{s.photo}</button>
    {message && <p role="status">{message}</p>}
    {album.map((photo,i) => <figure key={photo.at} style={{margin:'8px 0'}}>
      <a href={photo.src} download={`TownCoded-${handle}-${photo.at}.jpg`}>
        <img alt={s.photos + ' ' + (i+1)} src={photo.src} loading="lazy" style={{ width:'100%',borderRadius:12 }}/>
      </a>
      <figcaption>{new Date(photo.at).toLocaleString(lang)} <button className="btn small danger" onClick={async () => {
        if (await askConfirm(s.clear)) update(album.filter(item => item !== photo));
      }}>{s.remove}</button></figcaption>
    </figure>)}
  </details>;
}
