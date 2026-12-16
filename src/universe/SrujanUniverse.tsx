import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { PortfolioContent, ProfileEntries } from '../apps/PortfolioContent';
import type { Input } from '../character/movement';
import { portfolio } from '../content/portfolio';
import { StudioAsset } from '../world/StudioAsset';
import { buildingById, buildings } from './buildings';
import type { BuildingId, UniverseLink } from './buildings';

const UniverseCanvas = lazy(() => import('./UniverseCanvas'));
const TAP_SLOP = 8;
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

function BuildingContent({ id }: { id: BuildingId }) {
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
      return <PortfolioContent app="projects" />;
    case 'contact':
      return (
        <>
          <PortfolioContent app="contact" />
          <a className="text-action" href="/resume">Open Resume</a>
        </>
      );
  }
}

export function SrujanUniverse({ exit, paused, reducedMotion }: {
  exit: () => void;
  paused: boolean;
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
  const fallbackMap = useRef<HTMLElement>(null);
  const [near, setNear] = useState<BuildingId | null>(null);
  const [arrival, setArrival] = useState<BuildingId | null>(null);
  const [open, setOpen] = useState<BuildingId | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [artFailed, setArtFailed] = useState(false);
  const noteArtFailure = useCallback(() => setArtFailed(true), []);
  const link = useMemo<UniverseLink>(() => ({ destination: null, near: setNear, arrived: setArrival, pick: null }), []);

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
    if (open) panel.current?.focus();
    else if (returnFromPanel.current) {
      returnFromPanel.current = false;
      (panelTrigger.current ?? viewport.current)?.focus();
      panelTrigger.current = null;
    } else if (status === 'fallback') fallbackMap.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [open, status]);

  function showBuilding(id: BuildingId, trigger: HTMLButtonElement | null = null) {
    release();
    panelTrigger.current = trigger;
    setArrival(null);
    setOpen(id);
  }

  function closeBuilding() {
    returnFromPanel.current = true;
    setOpen(null);
  }

  function travel(id: BuildingId, scrollToFocus = false) {
    release();
    setOpen(null);
    setNear(null);
    setArrival(null);
    link.destination = id;
    viewport.current?.focus({ preventScroll: !scrollToFocus });
  }

  function visit(id: BuildingId, trigger: HTMLButtonElement, keyboard: boolean) {
    if (status === 'fallback') showBuilding(id, trigger);
    else travel(id, keyboard);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (open || paused || status !== 'ready' || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'KeyE' && near && !event.repeat) {
      event.preventDefault();
      showBuilding(near);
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
    const building = link.pick?.(event.clientX, event.clientY);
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
    <section className="universe" aria-labelledby="plaza-title" onKeyDown={(event) => {
      if (!open || event.key !== 'Escape') return;
      event.stopPropagation();
      closeBuilding();
    }}>
      <header className="universe-header">
        <h3 id="plaza-title">Plaza</h3>
        <button type="button" className="studio-button" onClick={exit}>Back to studio</button>
      </header>
      <div className="universe-scene">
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
          onLostPointerCapture={endOrbit}
        >
          {status !== 'fallback' && (
            <StudioAsset fallback={null} onFailure={fail}>
              <Suspense fallback={null}>
                <UniverseCanvas input={input.current} link={link} paused={paused || Boolean(open)}
                  reducedMotion={reducedMotion} onReady={ready} onFailure={fail} onArtFailure={noteArtFailure} />
              </Suspense>
            </StudioAsset>
          )}
        </div>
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
          <section ref={panel} className="universe-panel" aria-labelledby="plaza-building-title" tabIndex={-1}>
            <header className="universe-panel-header">
              <h4 id="plaza-building-title">{buildingById[open].title}</h4>
              <button type="button" className="studio-button" onClick={closeBuilding}>Close building</button>
            </header>
            <BuildingContent id={open} />
          </section>
        )}
      </div>
      <div className="universe-footer">
        <p id="plaza-controls">
          {status === 'ready' && (
            <>
              <span className="studio-keyboard-hint">WASD or arrows to walk. Drag to look. Press E at a door.</span>
              <span className="studio-touch-hint">Tap a building to travel there. Drag the movement pad to walk.</span>
            </>
          )}
        </p>
        <p className="universe-arrival" aria-live="polite" aria-atomic="true">
          {arrival && near === arrival ? `Arrived at ${buildingById[arrival].title}.` : ''}
        </p>
        {status === 'ready' && near && (
          <button type="button" className="studio-button" disabled={Boolean(open)}
            onClick={(event) => showBuilding(near, event.currentTarget)}>
            Enter {buildingById[near].title}
          </button>
        )}
        <nav ref={fallbackMap} className="universe-map" aria-label="Plaza map">
          {buildings.map(({ id, title }) => (
            <button key={id} type="button" className="studio-button" aria-current={near === id ? 'location' : undefined}
              onClick={(event) => visit(id, event.currentTarget, event.detail === 0)}>
              {status === 'fallback' ? 'Open' : 'Travel to'} {title}
            </button>
          ))}
        </nav>
      </div>
    </section>
  );
}
