import { useEffect, useRef } from 'react';
import type { Ref } from 'react';
import { buildings } from './buildings';
import type { BuildingId, UniverseLink } from './buildings';

const CENTER = 100;
const PIXELS_PER_METRE = 2.7;
const MARKER_LIMIT = 32;

/** The plaza's own inlay drawn from above, with a button on each building. */
export function PlazaMap({ ref, link, near, action, onVisit }: {
  ref: Ref<HTMLElement>;
  link: UniverseLink;
  near: BuildingId | null;
  action: 'Open' | 'Travel to';
  onVisit: (id: BuildingId, trigger: HTMLButtonElement, keyboard: boolean) => void;
}) {
  const marker = useRef<SVGPathElement>(null);
  useEffect(() => {
    link.track = (x, z, heading) => {
      const scale = PIXELS_PER_METRE * Math.min(1, MARKER_LIMIT / Math.max(Math.hypot(x, z), 1));
      const degrees = -heading * 180 / Math.PI;
      marker.current?.setAttribute('transform', `translate(${CENTER + x * scale} ${CENTER + z * scale}) rotate(${degrees})`);
    };
    return () => { link.track = null; };
  }, [link]);

  return (
    <nav ref={ref} className="universe-map" aria-label="Plaza map">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path className="map-paths" d="M100 80V58M100 120v22M120 100h22M80 100H58" />
        <circle className="map-ring" cx={CENTER} cy={CENTER} r="20" />
        {action === 'Travel to' && <path ref={marker} className="map-you" d="M0-8 6 7 0 4-6 7Z" transform="translate(100 111)" />}
      </svg>
      {buildings.map(({ id, title }) => (
        <button key={id} type="button" data-building={id} aria-current={near === id ? 'location' : undefined}
          onClick={(event) => onVisit(id, event.currentTarget, event.detail === 0)}>
          <span className="visually-hidden">{action} </span>{title}
        </button>
      ))}
    </nav>
  );
}
