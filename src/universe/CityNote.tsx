import { describeWeather, HUBBALLI } from './climate';
import type { City } from './useLiveCity';

const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: HUBBALLI.zone });

/** Says what the sky and the lit tower stand for. */
export function CityNote({ city: { now, weather, activity, profile } }: { city: City }) {
  return (
    <div className="city-note">
      <p><strong>{HUBBALLI.name}</strong> {clock.format(now)}{weather && `, ${Math.round(weather.celsius)}°C, ${describeWeather(weather)}`}</p>
      {activity && profile && (
        <p>
          <a href={profile} target="_blank" rel="noopener noreferrer">
            {activity.week}{activity.isPartial && '+'} {activity.week === 1 ? 'window' : 'windows'} lit by this week’s GitHub activity<span className="visually-hidden"> (opens in a new tab)</span>
          </a>
          {activity.today > 0 && <span className="city-today">{activity.today} in the past day</span>}
        </p>
      )}
    </div>
  );
}
