import { useEffect, useState } from 'react';
import { PLACE_LIST, SAMPLE_WEATHER } from '../data/places';

/**
 * Live weather for the three homes from Open-Meteo (free, no key, no account).
 * Cached in sessionStorage for 30 minutes. Falls back to SAMPLE_WEATHER when
 * offline, and says so through `source`.
 */

const KEY = 'nirvana:weather';
const TTL = 30 * 60 * 1000;

const url = (p) =>
  'https://api.open-meteo.com/v1/forecast'
  + `?latitude=${p.lat}&longitude=${p.lon}`
  + '&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m'
  + '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max'
  + '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=5';

function normalise(j) {
  const clock = (iso) => iso?.slice(11, 16) ?? '';
  return {
    temp: Math.round(j.current.temperature_2m),
    code: j.current.weather_code,
    wind: Math.round(j.current.wind_speed_10m),
    humidity: j.current.relative_humidity_2m,
    days: j.daily.time.map((date, i) => ({
      date,
      code: j.daily.weather_code[i],
      max: Math.round(j.daily.temperature_2m_max[i]),
      min: Math.round(j.daily.temperature_2m_min[i]),
      rain: j.daily.precipitation_probability_max?.[i] ?? 0,
      sunrise: clock(j.daily.sunrise[i]),
      sunset: clock(j.daily.sunset[i]),
    })),
  };
}

/** WMO weather code to a label and an icon name. */
export function describeWeather(code) {
  if (code === 0) return { label: 'Clear', icon: 'sun' };
  if (code === 1) return { label: 'Mostly clear', icon: 'sun' };
  if (code === 2) return { label: 'Partly cloudy', icon: 'cloudSun' };
  if (code === 3) return { label: 'Overcast', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Fog', icon: 'cloud' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', icon: 'rain' };
  if (code >= 61 && code <= 67) return { label: 'Rain', icon: 'rain' };
  if (code >= 71 && code <= 77) return { label: 'Snow', icon: 'snow' };
  if (code >= 80 && code <= 82) return { label: 'Showers', icon: 'rain' };
  if (code === 85 || code === 86) return { label: 'Snow showers', icon: 'snow' };
  if (code >= 95) return { label: 'Thunderstorm', icon: 'storm' };
  return { label: 'Cloudy', icon: 'cloud' };
}

function readCache() {
  try {
    const c = JSON.parse(sessionStorage.getItem(KEY));
    if (c && Date.now() - c.at < TTL && c.byId) return c;
  } catch { /* no cache */ }
  return null;
}

export function useWeather() {
  const [state, setState] = useState(() => {
    const c = readCache();
    return c ? { byId: c.byId, source: 'live', at: c.at } : { byId: SAMPLE_WEATHER, source: 'loading', at: null };
  });

  useEffect(() => {
    if (state.source !== 'loading') return undefined;
    let dead = false;
    (async () => {
      try {
        const entries = await Promise.all(PLACE_LIST.map(async (p) => {
          const r = await fetch(url(p));
          if (!r.ok) throw new Error(`weather ${r.status}`);
          return [p.id, normalise(await r.json())];
        }));
        if (dead) return;
        const byId = Object.fromEntries(entries);
        const at = Date.now();
        try { sessionStorage.setItem(KEY, JSON.stringify({ at, byId })); } catch { /* private mode */ }
        setState({ byId, source: 'live', at });
      } catch {
        if (!dead) setState({ byId: SAMPLE_WEATHER, source: 'sample', at: null });
      }
    })();
    return () => { dead = true; };
  }, [state.source]);

  return state;
}

/** Local wall-clock time at a place. */
export function localTime(tz, now = new Date()) {
  try {
    return now.toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}
