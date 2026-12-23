import type { Ref } from 'react';
import { buildings } from './buildings';
import type { BuildingId } from './buildings';

/** The plaza's street sign: one plate for each building, with the nearest one lit. */
export function PlazaMap({ ref, near, action, onVisit }: {
  ref: Ref<HTMLElement>;
  near: BuildingId | null;
  action: 'Open' | 'Travel to';
  onVisit: (id: BuildingId, trigger: HTMLButtonElement, keyboard: boolean) => void;
}) {
  return (
    <nav ref={ref} className="universe-map sign" aria-label="Plaza map">
      {buildings.map(({ id, title, label }) => (
        <button key={id} type="button" aria-current={near === id ? 'location' : undefined}
          onClick={(event) => onVisit(id, event.currentTarget, event.detail === 0)}>
          <span><span className="visually-hidden">{action} </span>{title}</span>
          <small>{label}</small>
        </button>
      ))}
    </nav>
  );
}
