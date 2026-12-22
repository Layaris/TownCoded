/** A time to the hundredth, as the runs and the climbs show it. */
export const clock = (ms: number) => `${ms >= 60_000 ? Math.floor(ms / 60_000) + ':' : ''}${((ms % 60_000) / 1000).toFixed(2).padStart(ms >= 60_000 ? 5 : 4, '0')}`;
