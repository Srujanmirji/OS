import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { PortfolioContent, ProfileEntries } from '../apps/PortfolioContent';
import { WorkshopBoard } from '../apps/Projects';
import type { Input } from '../character/movement';
import { portfolio } from '../content/portfolio';
import { StudioAsset } from '../world/StudioAsset';
import type { Quality } from '../preferences/quality';
import { buildingById } from './buildings';
import { PlazaMap } from './PlazaMap';
import type { BuildingId, UniverseLink } from './buildings';

const UniverseCanvas = lazy(async () => {
  // Signs are painted once, so their font has to be ready first. A failed font falls back to the system face.
  const fonts = Promise.all(['500', '800'].map((weight) => document.fonts.load(`${weight} 30px Archivo`))).catch(() => []);
  const [canvas] = await Promise.all([import('./UniverseCanvas'), fonts]);
  return canvas;
});
const TAP_SLOP = 8;
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

function BuildingContent({ id, spot }: { id: BuildingId; spot: string | null }) {
  switch (id) {
    case 'institute':
      return portfolio.education.length
        ? <ProfileEntries title="Education" entries={portfolio.education} />
        : <p className="muted">Education details are coming soon.</p>;
    case 'company':
      return portfolio.experience.length
        ? <ProfileEntries title="Experience" entries={portfolio.experience} />
        : <p className="muted">Work experience details are coming soon.</p>;
    case 'workshop':
      return <WorkshopBoard near={spot} />;
    case 'contact':
      return (
        <>
          <PortfolioContent app="contact" />
          <a className="text-action" href="/resume">Open Resume</a>
        </>
      );
  }
}

export function SrujanUniverse({ paused, quality, adaptive, reportQuality, reducedMotion }: {
  paused: boolean;
  quality: Quality;
  adaptive: boolean;
  reportQuality: (p90: number) => void;
  reducedMotion: () => boolean;
}) {
  const input = useRef<Input>({ active: false, keys: new Set(), stickX: 0, stickY: 0, yaw: 0 });
  const drag = useRef<{
    startX: number; startY: number; x: number; moved: boolean; id: number; element: HTMLElement;
  } | null>(null);
  const stick = useRef<{ id: number; element: HTMLButtonElement } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const panelTrigger = useRef<HTMLButtonElement>(null);
  const returnFromPanel = useRef(false);
  const map = useRef<HTMLElement>(null);
  const [near, setNear] = useState<BuildingId | null>(null);
  const [arrival, setArrival] = useState<BuildingId | null>(null);
  const [inside, setInside] = useState<BuildingId | null>(null);
  const [spot, setSpot] = useState<string | null>(null);
  const [open, setOpen] = useState<BuildingId | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [artFailed, setArtFailed] = useState(false);
  const noteArtFailure = useCallback(() => setArtFailed(true), []);
  const link = useMemo<UniverseLink>(() => ({ destination: null, spot: setSpot, near: setNear, arrived: setArrival, pick: null }), []);

  const release = useCallback(() => {
    const controls = input.current;
    controls.keys.clear();
    controls.stickX = controls.stickY = 0;
    controls.active = false;
    for (const pointer of [drag, stick]) {
      const capture = pointer.current;
      pointer.current = null;
      if (capture?.element.hasPointerCapture(capture.id)) capture.element.releasePointerCapture(capture.id);
    }
  }, []);

  const ready = useCallback(() => setStatus((value) => value === 'loading' ? 'ready' : value), []);
  const fail = useCallback(() => {
    release();
    setArrival(null);
    setInside(null);
    setStatus('fallback');
  }, [release]);

  useEffect(() => {
    viewport.current?.focus({ preventScroll: true });
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('blur', release);
      release();
    };
  }, [release]);

  useEffect(() => {
    if (paused) release();
    if (status !== 'loading' || paused) return;
    const timeout = window.setTimeout(fail, 12000);
    return () => window.clearTimeout(timeout);
  }, [status, paused, release, fail]);

  useEffect(() => {
    if (open) {
      panel.current?.focus();
      return;
    }
    // The button that opened the panel can be gone by now, after a move or a lost 3D view.
    const trigger = returnFromPanel.current && panelTrigger.current?.isConnected ? panelTrigger.current : null;
    if (trigger) trigger.focus();
    else if (status === 'fallback') map.current?.querySelector('button')?.focus({ preventScroll: true });
    else if (returnFromPanel.current) viewport.current?.focus();
    returnFromPanel.current = false;
    panelTrigger.current = null;
  }, [open, status]);

  function showBuilding(id: BuildingId, trigger: HTMLButtonElement | null = null) {
    release();
    panelTrigger.current = trigger;
    setArrival(null);
    setOpen(id);
  }

  function move(id: BuildingId, into: boolean) {
    release();
    setOpen(null);
    setNear(null);
    setArrival(null);
    setInside(into ? id : null);
    link.destination = { id, inside: into };
  }

  function go(id: BuildingId, into: boolean) {
    move(id, into);
    viewport.current?.focus({ preventScroll: true });
  }

  /** A room that cannot draw still gives its information. */
  function roomFailed() {
    if (!inside) return;
    move(inside, false);
    setOpen(inside);
  }

  function closeBuilding() {
    returnFromPanel.current = true;
    setOpen(null);
  }

  function travel(id: BuildingId, scrollToFocus = false) {
    move(id, false);
    viewport.current?.focus({ preventScroll: !scrollToFocus });
  }

  function visit(id: BuildingId, trigger: HTMLButtonElement, keyboard: boolean) {
    if (status === 'fallback') showBuilding(id, trigger);
    else travel(id, keyboard);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (open || paused || status !== 'ready' || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'KeyE' && !event.repeat && (inside ?? near)) {
      event.preventDefault();
      if (!inside) { if (near) go(near, true); }
      else if (spot === 'exit') go(inside, false);
      else showBuilding(inside);
    } else if (movementKeys.has(event.code)) {
      event.preventDefault();
      input.current.active = true;
      input.current.keys.add(event.code);
    }
  }

  function beginOrbit(event: PointerEvent<HTMLDivElement>) {
    if (open || paused || status !== 'ready' || event.button !== 0 || !event.isPrimary || drag.current) return;
    const element = event.currentTarget;
    element.focus({ preventScroll: true });
    drag.current = {
      id: event.pointerId, element,
      startX: event.clientX, startY: event.clientY, x: event.clientX, moved: false,
    };
  }

  function orbit(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    if (!gesture.moved) {
      const dx = Math.abs(event.clientX - gesture.startX);
      const dy = Math.abs(event.clientY - gesture.startY);
      if (Math.max(dx, dy) < TAP_SLOP) return;
      gesture.moved = true;
      if (event.pointerType === 'touch' && dy > dx) {
        drag.current = null;
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    input.current.yaw -= (event.clientX - gesture.x) * 0.008;
    gesture.x = event.clientX;
  }

  function endOrbit(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    drag.current = null;
    if (event.type !== 'pointerup' || event.pointerType !== 'touch' || gesture.moved || paused) return;
    if (Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) >= TAP_SLOP) return;
    const building = inside ? null : link.pick?.(event.clientX, event.clientY);
    if (building) travel(building);
  }

  function steer(event: PointerEvent<HTMLButtonElement>) {
    if (stick.current?.id !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    input.current.stickX = (event.clientX - rect.x) / (rect.width / 2) - 1;
    input.current.stickY = (event.clientY - rect.y) / (rect.height / 2) - 1;
  }

  function stopSteering(event: PointerEvent<HTMLButtonElement>) {
    if (stick.current?.id !== event.pointerId) return;
    stick.current = null;
    input.current.stickX = input.current.stickY = 0;
  }

  return (
    <section className="universe" aria-label="Plaza" data-open={open ?? undefined} data-inside={inside ?? undefined} onKeyDown={(event) => {
      if (!open || event.key !== 'Escape') return;
      event.stopPropagation();
      closeBuilding();
    }}>
        <div
          ref={viewport}
          className="universe-viewport"
          tabIndex={open || status === 'fallback' ? -1 : 0}
          role="group"
          aria-label="Plaza movement area"
          aria-describedby="plaza-controls"
          aria-hidden={Boolean(open) || status === 'fallback' || undefined}
          onKeyDown={onKeyDown}
          onKeyUp={(event) => { input.current.keys.delete(event.code); }}
          onBlur={release}
          onPointerDown={beginOrbit}
          onPointerMove={orbit}
          onPointerUp={endOrbit}
          onPointerLeave={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) endOrbit(event);
          }}
          onPointerCancel={endOrbit}
          // The canvas gives up its own touch capture when the drag begins. Only losing ours ends it.
          onLostPointerCapture={(event) => { if (event.target === event.currentTarget) endOrbit(event); }}
        >
          {status !== 'fallback' && (
            <StudioAsset fallback={null} onFailure={fail}>
              <Suspense fallback={null}>
                <UniverseCanvas input={input.current} link={link} inside={inside} paused={paused || Boolean(open)}
                  quality={quality} adaptive={adaptive} reportQuality={reportQuality}
                  reducedMotion={reducedMotion} onReady={ready} onFailure={fail} onArtFailure={noteArtFailure} onRoomFailure={roomFailed} />
              </Suspense>
            </StudioAsset>
          )}
        </div>
        <div key={inside ?? 'plaza'} className="universe-fade" aria-hidden="true" />
        {status === 'loading' && <p className="universe-status" role="status">Loading the plaza…</p>}
        {status === 'ready' && artFailed && (
          <p className="universe-status" role="status">Campus art could not load. You can still explore the plaza.</p>
        )}
        {status === 'fallback' && (
          <p className="universe-status" role="status">The plaza could not load. Open a building from the map.</p>
        )}
        {status === 'ready' && !open && (
          <button type="button" tabIndex={-1} className="studio-stick" aria-label="Move through the plaza"
            onPointerDown={(event) => {
              if (paused || stick.current) return;
              event.preventDefault();
              viewport.current?.focus({ preventScroll: true });
              input.current.active = true;
              event.currentTarget.setPointerCapture(event.pointerId);
              stick.current = { id: event.pointerId, element: event.currentTarget };
              steer(event);
            }}
            onPointerMove={steer}
            onPointerUp={stopSteering}
            onPointerCancel={stopSteering}
            onLostPointerCapture={stopSteering}
          >Move</button>
        )}
        {open && (
          <section ref={panel} className="universe-panel board" aria-labelledby="plaza-building-title" tabIndex={-1}>
            <header className="universe-panel-header">
              <h4 id="plaza-building-title">{buildingById[open].title}</h4>
              <button type="button" className="text-action" onClick={closeBuilding}>Close building</button>
            </header>
            <BuildingContent id={open} spot={inside ? spot : null} />
          </section>
        )}
        <p id="plaza-controls" className="world-hint">
          {status === 'ready' && (
            <>
              <span className="studio-keyboard-hint">WASD or arrows to walk. Drag to look. Press E {!inside ? 'at a door' : spot === 'exit' ? 'to leave' : 'to read'}.</span>
              <span className="studio-touch-hint">{inside ? 'Drag the movement pad to walk up to a display.' : 'Tap a building to travel there. Drag the movement pad to walk.'}</span>
            </>
          )}
        </p>
        <div className="universe-prompt">
          <p className="universe-arrival" aria-live="polite" aria-atomic="true">
            {arrival && (inside ? `Inside ${buildingById[inside].title}.` : near === arrival && `Arrived at ${buildingById[arrival].title}.`)}
          </p>
          {status === 'ready' && inside && spot !== 'exit' && (
            <button type="button" className="universe-enter" disabled={Boolean(open)}
              onClick={(event) => showBuilding(inside, event.currentTarget)}>
              <kbd aria-hidden="true">E</kbd>Read {spot ?? 'details'}
            </button>
          )}
          {status === 'ready' && inside && (
            <button type="button" className={spot === 'exit' ? 'universe-enter' : 'studio-button'} disabled={Boolean(open)} onClick={() => go(inside, false)}>
              {spot === 'exit' && <kbd aria-hidden="true">E</kbd>}Back to plaza
            </button>
          )}
          {status === 'ready' && !inside && near && (
            <button type="button" className="universe-enter" disabled={Boolean(open)}
              onClick={() => go(near, true)}>
              <kbd aria-hidden="true">E</kbd>Enter {buildingById[near].title}
            </button>
          )}
        </div>
        <PlazaMap ref={map} near={inside ?? near} action={status === 'fallback' ? 'Open' : 'Travel to'} onVisit={visit} />
    </section>
  );
}
