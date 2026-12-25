import { describeWeather, HUBBALLI } from './climate';
import type { City } from './useLiveCity';

const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: HUBBALLI.zone });

/** Says what the sky, the lit tower and the figures of light stand for. */
export function CityNote({ city, others, canChime }: { city: City | null; others: number; canChime: boolean }) {
  if (!city && !others) return null;
  const { now, weather, activity, profile } = city ?? {};
  return (
    <div className="city-note">
      {now !== undefined && <p><strong>{HUBBALLI.name}</strong> {clock.format(now)}{weather && `, ${Math.round(weather.celsius)}°C, ${describeWeather(weather)}`}</p>}
      {activity && profile && (
        <p>
          <a href={profile} target="_blank" rel="noopener noreferrer">
            {activity.week}{activity.isPartial && '+'} {activity.week === 1 ? 'window' : 'windows'} lit by this week’s GitHub activity<span className="visually-hidden"> (opens in a new tab)</span>
          </a>
          {activity.today > 0 && <span className="city-today">{activity.today} in the past day</span>}
        </p>
      )}
      {others > 0 && <p className="city-people"><strong>{others + 1} people exploring right now</strong><span>They see you as a figure of light, too.{canChime && ' Chime together in the middle of the plaza.'}</span></p>}
    </div>
  );
}
