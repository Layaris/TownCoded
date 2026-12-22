# What's new, one file per entry

Add `YYYY-MM-DD-HHMM-short-name.ts` (UTC time of when you merge: the box shows what is newer than the last entry seen). Never edit `../changelog.ts`.

```ts
import type { Release } from '../changelog';

export default {
  id: '2026-12-22-short-name', // unique, never reused
  date: '2026-12-22',
  en: { title: '...', items: ['...'] },
  it: { title: '...', items: ['...'] },
} satisfies Release;
```
