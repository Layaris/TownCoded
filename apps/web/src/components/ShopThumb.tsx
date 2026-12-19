import { useState } from 'react';
import { shopThumbPath } from '../shopThumbs';

/** Static picture of the item (made by scripts/shop-thumbs.mjs); the colour chip stays as a fallback. */
export function ShopThumb({ id, color, label, onOpen }: { id: string; color: string; label: string; onOpen?: () => void }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return onOpen ? (
      <button
        type="button"
        className="shop-thumb shop-thumb-fallback"
        style={{ backgroundColor: color }}
        onClick={onOpen}
        aria-label={label}
      />
    ) : (
      <span className="swatch" style={{ background: color }} aria-hidden="true" />
    );
  const img = (
    <img
      src={shopThumbPath(id)}
      alt={label}
      loading="lazy"
      decoding="async"
      width={256}
      height={256}
      onError={() => setFailed(true)}
    />
  );
  return onOpen ? (
    <button
      type="button"
      className={`shop-thumb${id.startsWith('aura_') || id.startsWith('trail_') ? ' effect-thumb' : ''}`}
      onClick={onOpen}
      aria-label={label}
    >
      {img}
    </button>
  ) : (
    <span className="shop-thumb">{img}</span>
  );
}
