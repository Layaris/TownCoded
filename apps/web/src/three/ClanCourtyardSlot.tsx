import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ClanDetail } from '../api';
import { GraphicAsset } from './GraphicAssetBoundary';
import { detailedGraphics } from './graphics';

const ClanCourtyard = lazy(() => import('./ClanCourtyard').then((module) => ({ default: module.ClanCourtyard })));

export function ClanCourtyardSlot({ clan }: { clan: ClanDetail }) {
  const slot = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = slot.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      const onScreen = entry?.isIntersecting ?? false;
      setVisible(onScreen);
      if (onScreen) setSeen(true);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  if (!detailedGraphics) return null;
  const placeholder = <div aria-hidden="true" style={{ height: 'clamp(245px,40vw,460px)' }} />;
  return (
    <div ref={slot} data-clan-courtyard="">
      {seen ? (
        <GraphicAsset key={clan.tag} fallback={null}>
          <Suspense fallback={placeholder}>
            <ClanCourtyard clan={clan} visible={visible} />
          </Suspense>
        </GraphicAsset>
      ) : placeholder}
    </div>
  );
}
