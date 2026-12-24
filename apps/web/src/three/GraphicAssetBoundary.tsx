import { Suspense, type ReactNode } from 'react';
import { Guard } from '../components/Guard';

/** `fallback` when the model is broken, `waiting` (the same if missing) while it loads. */
export function GraphicAsset({ fallback, waiting = fallback, children }: { fallback: ReactNode; waiting?: ReactNode; children: ReactNode }) {
  return (
    <Guard fallback={fallback}>
      <Suspense fallback={waiting}>{children}</Suspense>
    </Guard>
  );
}
