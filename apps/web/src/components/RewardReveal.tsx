import { ITEM_BY_ID } from '@towncoded/shared';
import { useState } from 'react';
import { shopThumbPath } from '../shopThumbs';
import { useLang } from '../i18n';
import { GameIcon } from './GameIcon';
import './reveal.css';

/** Only mounted on confirmed purchases or successful capsule draws. */
export function RewardReveal({ id, message, capsule = false }: { id: string; message: string; capsule?: boolean }) {
  const { lang } = useLang();
  const [broken, setBroken] = useState(false);
  const item = ITEM_BY_ID.get(id);
  return <div role="status" className={'reward-reveal' + (capsule ? ' capsule' : '')}>
    <span className="reward-stage" aria-hidden="true">
      {capsule && <><i/><i/></>}
      {broken || !item ? <GameIcon name="gift" /> : <img alt="" width="72" height="72" src={shopThumbPath(id)} onError={() => setBroken(true)} />}
    </span>
    <span>{message}{!capsule && item && <b>{item.name[lang]}</b>}</span>
  </div>;
}
