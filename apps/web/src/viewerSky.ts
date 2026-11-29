import { useEffect, useState } from 'react';
import type { Weather, WeatherKind } from '@towncoded/shared';
import { townHour } from './three/Atmosphere';

/**
 * The sky each viewer sees: their own clock and the weather where they are (approximate, from the server),
 * or the town's (Rome clock, town weather) if they prefer. Purely visual: game rules always use town time.
 */
export type TimeMode = 'local' | 'town';
const KEY = 'tc_time_mode';
const REFRESH_MS = 30 * 60_000;

export function localHour(now: number): number {
  const d = new Date(now);
  return d.getHours() + d.getMinutes() / 60;
}

export function skyHour(now: number, mode: TimeMode): number {
  return mode === 'town' ? townHour(now) : localHour(now);
}

export function previewHour(query: URLSearchParams): number | undefined {
  const value = query.get('hour');
  if (value === null) return;
  const hour = Number(value);
  if (hour >= 0 && hour < 24) return hour;
}

export function previewWeatherKind(query: URLSearchParams): WeatherKind | undefined {
  const value = query.get('weather');
  return (['clear', 'cloudy', 'fog', 'rain', 'snow', 'storm'] as const).find((kind) => kind === value);
}

export function useViewerSky(townWeather: Weather | null | undefined) {
  const [mode, setMode] = useState<TimeMode>(() => {
    try {
      return localStorage.getItem(KEY) === 'town' ? 'town' : 'local';
    } catch {
      return 'local';
    }
  });
  const [here, setHere] = useState<Weather | null>(null);
  useEffect(() => {
    if (mode !== 'local') return;
    let stop = false;
    const load = () =>
      fetch('/api/v1/weather/here')
        .then((r) => (r.ok ? r.json() : null))
        .then((r: { weather?: Weather | null } | null) => {
          if (!stop && r?.weather) setHere(r.weather);
        })
        .catch(() => undefined);
    void load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [mode]);
  const toggle = () => {
    const next: TimeMode = mode === 'local' ? 'town' : 'local';
    setMode(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* the choice just will not be remembered */
    }
  };
  return { mode, toggle, weather: mode === 'local' ? (here ?? townWeather ?? null) : (townWeather ?? null) };
}
