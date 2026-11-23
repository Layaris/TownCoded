import type { Weather, WeatherKind } from '@towncoded/shared';

/** Maps WMO weather codes (Open-Meteo) to the few kinds the world can draw. */
export function weatherKind(code: number): WeatherKind {
  if (code === 0 || code === 1) return 'clear';
  if (code === 2 || code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  if (code >= 51) return 'rain';
  return 'cloudy';
}

/** Current weather from Open-Meteo (free, no key; non-commercial use). */
export async function fetchWeather(lat: string, lon: string): Promise<Weather | null> {
  const u = new URL('https://api.open-meteo.com/v1/forecast');
  u.searchParams.set('latitude', lat);
  u.searchParams.set('longitude', lon);
  u.searchParams.set('current', 'temperature_2m,weather_code,wind_speed_10m,is_day');
  const res = await fetch(u, { headers: { 'User-Agent': 'towncoded-weather' } });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number; is_day?: number };
  };
  const cur = data.current;
  if (!cur || typeof cur.weather_code !== 'number') return null;
  return {
    kind: weatherKind(cur.weather_code),
    temperatureC: Math.round(cur.temperature_2m ?? 0),
    windSpeed: cur.wind_speed_10m ?? 0,
    isDay: cur.is_day === 1,
    fetchedAt: Date.now(),
  };
}
