import { Html as Drei } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import type { ComponentProps } from 'react';

/**
 * Words that stand in the scene. Always this one, never the one of drei: that one changes its parent in the instant in which the scene
 * starts to listen to the pointer. A name there from the first frame was then written twice in the same box, wiped away, and the whole
 * page broke when its spirit left (the companions in the pagoda). So nothing is written until the scene listens.
 */
export function Html(props: ComponentProps<typeof Drei>) {
  const listening = useThree((s) => !!s.events.connected);
  return listening ? <Drei {...props} /> : null;
}
