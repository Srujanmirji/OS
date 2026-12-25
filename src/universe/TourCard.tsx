import type { CSSProperties, Ref } from 'react';
import { portfolio } from '../content/portfolio';
import { tourStops } from './tour';

/** What the tour is showing, and the controls to pause it, move on or leave. */
export function TourCard({ ref, index, isPaused, isWaiting, onPause, onNext, onEnd, onReplay }: {
  ref: Ref<HTMLElement>;
  index: number;
  isPaused: boolean;
  /** The place is not on screen yet, so its time has not begun. */
  isWaiting: boolean;
  onPause: () => void;
  onNext: () => void;
  onEnd: () => void;
  onReplay: () => void;
}) {
  const { place, title, text, seconds } = tourStops[index]!;
  const isLast = index === tourStops.length - 1;
  return (
    <section ref={ref} className="tour-card" aria-label="Guided tour" tabIndex={-1} data-last={isLast || undefined}>
      <div aria-live="polite" aria-atomic="true">
        <p className="tour-place">{place}<span className="visually-hidden">.</span> <span>{index + 1} of {tourStops.length}</span></p>
        <h4>{title}</h4>
        {text && <p className="tour-text">{text}</p>}
      </div>
      {isLast ? (
        <>
          <div className="tour-actions">
            <a className="tour-main" href="/resume">Read the resume</a>
            {portfolio.email && <a className="studio-button" href={`mailto:${portfolio.email}`}>Email me</a>}
            {portfolio.links.map(({ label, href }) => (
              <a key={href} className="studio-button" href={href} target="_blank" rel="noopener noreferrer">
                {label}<span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            ))}
          </div>
          <div className="tour-actions">
            <button type="button" className="studio-walk" onClick={onEnd}>Walk around</button>
            <button type="button" className="studio-walk" onClick={onReplay}>Watch again</button>
          </div>
        </>
      ) : (
        <div className="tour-actions">
          <button type="button" className="studio-button" onClick={onPause}>{isPaused ? 'Play' : 'Pause'}</button>
          <button type="button" className="studio-button" onClick={onNext}>Next</button>
          <button type="button" className="studio-walk" onClick={onEnd}>End tour</button>
        </div>
      )}
      {!isLast && (
        <div key={index} className="tour-time" aria-hidden="true" data-still={isPaused || isWaiting || undefined}
          style={{ '--tour-seconds': `${seconds}s` } as CSSProperties} />
      )}
    </section>
  );
}
