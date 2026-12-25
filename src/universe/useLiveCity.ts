import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { portfolio } from '../content/portfolio';
import { countActivity, reachesPastWeek, readEvents } from './activity';
import type { Activity, GitHubEvent } from './activity';
import { climateAt, DUSK, HUBBALLI, readWeather } from './climate';
import type { Climate, Weather } from './climate';

export type City = { climate: Climate; now: number; weather: Weather | null; activity: Activity | null; profile: string | null };

const MINUTE = 60_000;
/** The sun moves about a degree between two looks. Each one redraws the shadows and reflections. */
const LOOK_EVERY = 5 * MINUTE;
/** Open-Meteo has new figures every 15 minutes, and GitHub answers one address 60 times an hour. */
const ASK_EVERY = 15 * MINUTE;
const PATIENCE = 10_000;
const PAGES = 3;

const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${HUBBALLI.latitude}&longitude=${HUBBALLI.longitude}&current=temperature_2m,weather_code,cloud_cover`;
const profile = portfolio.links.map(({ href }) => href).find((href) => /^https:\/\/github\.com\/[\w-]+\/?$/.test(href)) ?? null;
const account = profile?.split('/')[3];

type Answers = { askedAt: number; weather: Weather | null; activity: Activity | null };
/** Kept between visits, so coming back to the plaza does not ask again. */
let latest: Answers = { askedAt: -Infinity, weather: null, activity: null };
const listeners = new Set<() => void>();
function keep(part: Partial<Answers>) {
  latest = { ...latest, ...part };
  listeners.forEach((listener) => listener());
}
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const useAnswers = () => useSyncExternalStore(listen, () => latest);

async function ask(url: string, signal: AbortSignal): Promise<unknown> {
  const answer = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!answer.ok) throw new Error(`${answer.status}`);
  return answer.json();
}

async function askGitHub(signal: AbortSignal): Promise<Activity | null> {
  if (!account) return null;
  const events: GitHubEvent[] = [];
  const now = Date.now();
  for (let page = 1; page <= PAGES; page += 1) {
    const found = readEvents(await ask(`https://api.github.com/users/${account}/events/public?per_page=100&page=${page}`, signal));
    if (!found) return null;
    events.push(...found);
    if (found.length < 100 || reachesPastWeek(found, now)) return countActivity(events, now, false);
  }
  return countActivity(events, now, true);
}

/** The time and weather in Hubballi and the owner's week on GitHub. What cannot be fetched is null, never made up. */
export function useLiveCity(isLive: boolean): City {
  const [now, setNow] = useState(Date.now);
  const { weather, activity } = useAnswers();

  useEffect(() => {
    if (!isLive) return;
    let request = new AbortController();
    let isOver = false;
    let late = 0;
    const look = () => {
      setNow(Date.now());
      if (document.hidden || Date.now() - latest.askedAt < ASK_EVERY) return;
      keep({ askedAt: Date.now() });
      const { signal } = request = new AbortController();
      window.clearTimeout(late);
      late = window.setTimeout(() => request.abort(), PATIENCE);
      // An old answer would pass for a live one, so a failure clears it.
      const giveUp = (part: Partial<Answers>) => {
        keep(isOver ? { askedAt: -Infinity } : part);
      };
      ask(weatherUrl, signal).then((answer) => keep({ weather: readWeather(answer) }), () => giveUp({ weather: null }));
      askGitHub(signal).then((found) => keep({ activity: found }), () => giveUp({ activity: null }));
    };
    look();
    const timer = window.setInterval(look, MINUTE);
    document.addEventListener('visibilitychange', look);
    return () => {
      isOver = true;
      request.abort();
      window.clearTimeout(late);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [isLive]);

  const step = Math.floor(now / LOOK_EVERY) * LOOK_EVERY;
  const climate = useMemo(() => isLive ? climateAt(step, weather) : DUSK, [isLive, step, weather]);
  return useMemo(() => ({ climate, now, weather, activity: isLive ? activity : null, profile }), [climate, now, weather, activity, isLive]);
}

/**
 * The light outside the studio's window. It goes by the clock, and by the weather if the plaza has already asked for it.
 * The studio itself asks nobody: only entering the plaza shows a visitor's address to anyone.
 */
export function useStudioClimate(isLive: boolean): Climate {
  const [now, setNow] = useState(Date.now);
  const { weather } = useAnswers();
  useEffect(() => {
    if (!isLive) return;
    const look = () => setNow(Date.now());
    look();
    const timer = window.setInterval(look, MINUTE);
    return () => window.clearInterval(timer);
  }, [isLive]);
  const step = Math.floor(now / LOOK_EVERY) * LOOK_EVERY;
  return useMemo(() => isLive ? climateAt(step, weather) : DUSK, [isLive, step, weather]);
}
