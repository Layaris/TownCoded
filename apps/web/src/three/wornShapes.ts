import type { AgentView } from '@towncoded/shared';
import { tenguParts, type Worn } from './masterShapes';

/** What a spirit wears on the head or holds, drawn in code in the space of its body. The pieces are melted in the shape of the spirit. */
export function wornParts(agent: AgentView): Worn[] {
  return agent.head === 'master_tengu' ? tenguParts() : [];
}
