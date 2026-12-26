import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, Ref } from 'react';
import { Arrow } from '../app/Arrow';
import { EmailAddress } from '../apps/ContactDetails';
import { PortfolioContent, ProfileEntries } from '../apps/PortfolioContent';
import { useEmailCopy } from '../apps/useEmailCopy';
import { WorkshopBoard } from '../apps/Projects';
import { noteShift } from '../character/movement';
import type { Input } from '../character/movement';
import { portfolio } from '../content/portfolio';
import { ControlsHint, useControlsHint } from '../experience/ControlsHint';
import { TurnHint } from '../experience/TurnHint';
import { StudioAsset } from '../world/StudioAsset';
import type { Quality } from '../preferences/quality';
import { buildingById } from './buildings';
import { PlazaMap } from './PlazaMap';
import { CityNote } from './CityNote';
import { useLiveCity } from './useLiveCity';
import { auras } from '../presence/aura';
import { useCrowd } from '../presence/useCrowd';
import { soundscape } from '../sound/soundscape';
import { tourStops } from './tour';
import { TourCard } from './TourCard';
import type { BuildingId, UniverseLink } from './buildings';

const UniverseCanvas = lazy(async () => {
  // Signs are painted once, so their font has to be ready first. A failed font falls back to the system face.
  const fonts = Promise.allSettled(['500 30px Archivo', '800 30px Archivo', '800 30px "Noto Sans Kannada"'].map((font) => document.fonts.load(font)));
  const [canvas] = await Promise.all([import('./UniverseCanvas'), fonts]);
  return canvas;
});
/** The label says in English what the Institute says in Kannada. */
const PLAZA = { title: 'The Plaza', label: 'Hubballi–Dharwad' };

/** Fetches the plaza early. Any failure is reported when the plaza itself opens. */
export function prepareUniverse(quality: Quality) {
  import('./UniverseCanvas').then(({ preloadCampus }) => preloadCampus(quality === 'high')).catch(() => undefined);
}

const TAP_SLOP = 8;
const SAID_MS = 6000;
/** Room for a slow line to bring the code, on top of the scene's own wait for its art. Files that fail outright are caught at once. */
const LOADING_LIMIT_MS = 30000;
/** How long the fade covers a new place. Matches `universe-fade` in shell.css. */
const FADE_MS = 360;
/** A walk through a door takes 2 to 4 seconds. After this many milliseconds something is wrong. */
const LONGEST_ENTRANCE = 6000;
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

/** Keeps keyboard focus on the movement area, so a click on the prompt never stops the walk. */
const keepWalking = (event: PointerEvent) => event.preventDefault();

/** The email terminal: copy the address, or start a message to it. */
function EmailPrompt({ ref, email }: { ref: Ref<HTMLButtonElement>; email: string }) {
  const { address, result, message, copy } = useEmailCopy();
  return (
    <>
      {/* The address is on the screen in the room, so it is only repeated when the visitor has to copy it by hand. */}
      <div className={result === 'refused' ? 'universe-note' : 'visually-hidden'}>
        <p ref={address} className="universe-address"><EmailAddress email={email} /></p>
        <p aria-live="polite">{message}</p>
      </div>
      <div className="universe-pair">
        <button ref={ref} type="button" className="universe-enter universe-copy" onPointerDown={keepWalking} onClick={() => { void copy(); }}>
          <kbd aria-hidden="true">E</kbd>{result === 'copied' ? 'Copied' : 'Copy email'}
        </button>
        <a className="studio-button" href={`mailto:${email}`} onPointerDown={keepWalking}>Write an email</a>
      </div>
    </>
  );
}

export function SrujanUniverse({ isLive, meetsVisitors, aura, startsTour, holdsTour, paused, quality, adaptive, reportQuality, reducedMotion }: {
  /** The plaza follows the time and weather in Hubballi and the owner's work on GitHub. Otherwise it stays at dusk and asks nobody. */
  isLive: boolean;
  /** He sees the other visitors, and they see him. */
  meetsVisitors: boolean;
  /** The colour of his light, by its place in `auras`. */
  aura: number;
  /** He was sent here for the guided tour. */
  startsTour: boolean;
  /** Something else has his attention, so the tour waits. */
  holdsTour: boolean;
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
  /** The control that E presses: whatever the prompt offers right now. */
  const primary = useRef<HTMLElement | null>(null);
  const pressedByKey = useRef(false);
  /** When the last fade began. Infinity while the place behind it is not drawn yet, and there is none on the first arrival. */
  const fadedAt = useRef(-Infinity);
  const setPrimary = useCallback((element: HTMLElement | null) => { primary.current = element; }, []);
  const [near, setNear] = useState<BuildingId | null>(null);
  const [arrival, setArrival] = useState<BuildingId | 'plaza' | null>('plaza');
  const [inside, setInside] = useState<BuildingId | null>(null);
  const [cameOut, setCameOut] = useState(false);
  /** The building whose door he is going through, before the room takes over. */
  const [entering, setEntering] = useState<BuildingId | null>(null);
  /** Whether he can sit down for a chaha here, and how far he is with it. Only the first three keep him busy. */
  const [isOffered, setOffered] = useState(false);
  const [chaha, setChaha] = useState<'going' | 'seated' | 'rising' | 'stood' | null>(null);
  const isAtBench = chaha !== null && chaha !== 'stood';
  /** Whether he stands at the parked auto, and what he does in it. */
  const [isAutoNear, setAutoNear] = useState(false);
  const [ride, setRide] = useState<'waiting' | 'going' | 'out' | null>(null);
  const isDriving = ride === 'waiting' || ride === 'going';
  const [covering, setCovering] = useState(false);
  /** The place he has just cut to is not drawn yet. */
  const [isHidden, setHidden] = useState(false);
  const finish = useRef<(walk: boolean) => void>(() => undefined);
  /** The tour's shot, by its place in `tourStops`. */
  const [tour, setTour] = useState<number | null>(startsTour ? 0 : null);
  const [isTourPaused, setTourPaused] = useState(false);
  const tourCard = useRef<HTMLElement>(null);
  const next = useRef<() => void>(() => undefined);
  /** The last place whose title card has finished. */
  const [introduced, setIntroduced] = useState('');
  const [spot, setSpot] = useState<string | null>(null);
  const [open, setOpen] = useState<BuildingId | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [artFailed, setArtFailed] = useState(false);
  const noteArtFailure = useCallback(() => setArtFailed(true), []);
  const link = useMemo<UniverseLink>(() => ({ destination: null, entrance: null, covering: () => setCovering(true), entered: (walk) => finish.current(walk), spot: setSpot, near: setNear, arrived: setArrival, tour: null, toured: () => next.current(), pick: null,
    bench: null,
    offered: (value) => {
      setOffered(value);
      if (!value) setChaha((now) => now === 'stood' ? null : now);
    },
    auto: null,
    autoOffered: (value) => {
      setAutoNear(value);
      if (!value) setRide((now) => now === 'out' ? null : now);
    },
    leftAuto: () => setRide((now) => now && 'out'),
    // The canvas may say so a moment after the visitor got up again.
    sat: (state) => setChaha((now) => now === null || (state === 'seated' && now !== 'going') ? now : state),
  }), []);

  const city = useLiveCity(isLive);
  const { crowd, others } = useCrowd(meetsVisitors && status === 'ready' && !paused);
  useEffect(() => crowd.wear(aura), [crowd, aura]);
  /** Said for a while after a chime: that it was silent, or that the plaza answered. */
  const [said, setSaid] = useState<'silent' | 'answered' | 'both' | null>(null);
  const hasHinted = useRef(false);
  useEffect(() => crowd.watch(({ kind }) => { if (kind === 'pulse') setSaid((now) => now === 'silent' ? 'both' : 'answered'); }), [crowd]);
  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid(null), SAID_MS);
    return () => window.clearTimeout(timer);
  }, [said]);
  const place = inside ? buildingById[inside] : PLAZA;
  // The hint waits for the title card, so a phone never shows both.
  const hint = useControlsHint('plaza', status === 'ready' && !paused && !open && tour === null && introduced === place.title);
  const { moved } = hint;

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

  const reveal = useCallback(() => {
    if (fadedAt.current === Infinity) fadedAt.current = performance.now();
    setHidden(false);
    setStatus((value) => value === 'loading' ? 'ready' : value);
  }, []);
  const fail = useCallback(() => {
    release();
    setArrival(null);
    setInside(null);
    setEntering(null);
    link.bench = link.auto = null;
    setOffered(false);
    setChaha(null);
    setAutoNear(false);
    setRide(null);
    setTour(null);
    setStatus('fallback');
  }, [link, release]);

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
    const timeout = window.setTimeout(fail, LOADING_LIMIT_MS);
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

  function move(id: BuildingId, into: boolean, walk = false) {
    release();
    setOpen(null);
    setNear(null);
    setArrival(null);
    setInside(into ? id : null);
    setCameOut(Boolean(inside) && !into);
    if (into || inside) {
      fadedAt.current = Infinity;
      setHidden(true);
    }
    setEntering(null);
    setCovering(false);
    setOffered(false);
    setChaha(null);
    setAutoNear(false);
    setRide(null);
    link.entrance = link.bench = link.auto = null;
    link.destination = { id, inside: into, walk: walk && !reducedMotion() };
  }

  /** Walks him through the door. The room is only entered once he is through, or as soon as the visitor skips it. */
  function enter(id: BuildingId) {
    if (reducedMotion()) {
      go(id, true);
      return;
    }
    release();
    link.entrance = id;
    setEntering(id);
    viewport.current?.focus({ preventScroll: true });
  }

  function sitDown() {
    release();
    // What was said on arrival would be read out again when he gets up.
    setArrival(null);
    setChaha('going');
    link.bench = 'sit';
    viewport.current?.focus({ preventScroll: true });
  }

  function getUp() {
    if (!isAtBench || chaha === 'rising') return;
    setChaha('rising');
    link.bench = 'rise';
    viewport.current?.focus({ preventScroll: true });
  }

  function getIn() {
    release();
    setArrival(null);
    setRide('waiting');
    link.auto = 'drive';
    viewport.current?.focus({ preventScroll: true });
  }

  function steerAuto(goes: boolean) {
    setRide(goes ? 'going' : 'waiting');
    link.auto = goes ? 'go' : 'stop';
  }

  function getOut() {
    setRide('out');
    link.auto = 'out';
    viewport.current?.focus({ preventScroll: true });
  }

  function finishEntering(walk: boolean) {
    if (!entering) return;
    // The Skip button goes away. Focus that was on it returns to the view.
    if (document.activeElement === primary.current) viewport.current?.focus({ preventScroll: true });
    move(entering, true, walk);
  }
  useEffect(() => { finish.current = finishEntering; });
  // Nobody is watching, or no frame has been drawn for a long time: be in the room already.
  useEffect(() => {
    if (!entering) return;
    const skip = () => finish.current(false);
    if (paused) {
      skip();
      return;
    }
    const whenHidden = () => { if (document.hidden) skip(); };
    const timeout = window.setTimeout(skip, LONGEST_ENTRANCE);
    document.addEventListener('visibilitychange', whenHidden);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', whenHidden);
    };
  }, [entering, paused]);

  // Before paint, so the old shot is never seen after the cut.
  useLayoutEffect(() => {
    link.tour = tour === null ? null : { stop: tourStops[tour]!, at: 0, isPaused: false, isOver: false };
    return () => { link.tour = null; };
  }, [link, tour]);
  useLayoutEffect(() => { if (link.tour) link.tour.isPaused = isTourPaused || holdsTour; }, [link, tour, isTourPaused, holdsTour]);
  const isTouring = tour !== null && status === 'ready';
  useEffect(() => { if (isTouring) tourCard.current?.focus({ preventScroll: true }); }, [isTouring]);

  function film(index: number) {
    const { room } = tourStops[index]!;
    release();
    // The shots cut from place to place, so he is simply beside the bench again.
    if (isAtBench) link.bench = 'cut';
    setChaha(null);
    if (isDriving) link.auto = 'out';
    setRide(null);
    if (room !== inside) move(room ?? inside!, room !== null);
    setTour(index);
  }

  function startTour() {
    setTourPaused(false);
    film(0);
    tourCard.current?.focus({ preventScroll: true });
  }

  /** Leaves him where the tour was, with the controls. */
  function endTour() {
    setTour(null);
    viewport.current?.focus({ preventScroll: true });
  }

  /** The last shot stays, with the ways to get in touch. */
  function nextStop() {
    if (tour !== null && tour < tourStops.length - 1) film(tour + 1);
  }
  useEffect(() => { next.current = nextStop; });

  function go(id: BuildingId, into: boolean, walk = false) {
    move(id, into, walk);
    viewport.current?.focus({ preventScroll: true });
  }

  /** A room that cannot draw still gives its information. */
  function roomFailed() {
    if (!inside) return;
    setTour(null);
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

  function chime() {
    if (open || paused || entering || isDriving || isHidden || !crowd.ring() || soundscape.isOn() || hasHinted.current) return;
    hasHinted.current = true;
    setSaid('silent');
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (open || paused || status !== 'ready' || event.altKey || event.ctrlKey || event.metaKey) return;
    // E has nothing to press on the tour, and walking off ends it below.
    if (tour !== null) return;
    noteShift(input.current.keys, event.shiftKey);
    if (event.code === 'KeyE' && !event.repeat && primary.current) {
      event.preventDefault();
      // A second press at a door would act on a room that the fade still covers.
      if (!reducedMotion() && performance.now() - fadedAt.current < FADE_MS) return;
      pressedByKey.current = true;
      primary.current.click();
      pressedByKey.current = false;
    } else if (event.code === 'KeyC' && !event.repeat) {
      event.preventDefault();
      chime();
    } else if (movementKeys.has(event.code)) {
      event.preventDefault();
      if (isDriving) {
        // The road is fixed, so left and right have nothing to do.
        if (event.repeat) return;
        if (event.code === 'KeyW' || event.code === 'ArrowUp') steerAuto(true);
        if (event.code === 'KeyS' || event.code === 'ArrowDown') steerAuto(false);
        return;
      }
      // A key still held from the walk there is not a wish to get up.
      if (isAtBench && chaha !== 'rising' && event.repeat) return;
      getUp();
      moved();
      input.current.active = true;
      input.current.keys.add(event.code);
    }
  }

  function beginOrbit(event: PointerEvent<HTMLDivElement>) {
    if (open || paused || status !== 'ready' || event.button !== 0 || !event.isPrimary || drag.current) return;
    if (tour !== null) {
      endTour();
      return;
    }
    if (entering) {
      finishEntering(false);
      return;
    }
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
    const building = inside || isAtBench || isDriving ? null : link.pick?.(event.clientX, event.clientY);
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

  const leaving = spot === 'exit';
  const contactSpot = inside === 'contact' ? spot : null;
  const email = contactSpot === 'Email' ? portfolio.email : null;
  const profile = portfolio.links.find(({ label }) => label === contactSpot);

  return (
    <section className="universe" aria-label="Plaza" data-open={open ?? undefined} data-inside={inside ?? undefined} data-entering={entering ?? undefined} data-touring={tour !== null || undefined} onKeyDown={(event) => {
      if (tour !== null) {
        const isWalkingOff = movementKeys.has(event.code) && !event.altKey && !event.ctrlKey && !event.metaKey;
        if (event.key !== 'Escape' && !isWalkingOff) return;
        event.stopPropagation();
        event.preventDefault();
        endTour();
        return;
      }
      if (entering && event.key === 'Escape') {
        event.stopPropagation();
        finishEntering(false);
        return;
      }
      if (isAtBench && event.key === 'Escape') {
        event.stopPropagation();
        getUp();
        return;
      }
      if (isDriving && event.key === 'Escape') {
        event.stopPropagation();
        getOut();
        return;
      }
      if (!open && status === 'ready' && hint.onKey(event)) return;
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
          onKeyUp={(event) => {
            input.current.keys.delete(event.code);
            noteShift(input.current.keys, event.shiftKey);
          }}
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
                <UniverseCanvas input={input.current} link={link} city={city} crowd={crowd} others={others} inside={inside} paused={paused || Boolean(open)}
                  quality={quality} adaptive={adaptive} reportQuality={reportQuality}
                  reducedMotion={reducedMotion} onShown={reveal} onFailure={fail} onArtFailure={noteArtFailure} onRoomFailure={roomFailed} />
              </Suspense>
            </StudioAsset>
          )}
        </div>
        <div key={`${inside ?? 'plaza'} ${tour ?? ''}`} className="universe-fade" data-covering={covering || undefined} data-hidden={(isHidden && status === 'ready') || undefined} aria-hidden="true" />
        {status === 'loading' && <p className="universe-status" role="status">Loading the plaza…</p>}
        {status === 'ready' && artFailed && (
          <p className="universe-status" role="status">Campus art could not load. You can still explore the plaza.</p>
        )}
        {status === 'fallback' && (
          <p className="universe-status" role="status">The plaza could not load. Open a building from the map.</p>
        )}
        {status === 'ready' && !open && !isDriving && (
          <button type="button" tabIndex={-1} className="studio-stick" aria-label="Move through the plaza"
            onPointerDown={(event) => {
              if (paused || stick.current || entering) return;
              event.preventDefault();
              viewport.current?.focus({ preventScroll: true });
              getUp();
              moved();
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
        <div className="universe-prompt">
          <p className="visually-hidden" aria-live="polite" aria-atomic="true">
            {status === 'ready' && tour === null && chaha === 'seated' && 'Seated at the chaha stall with a glass of chaha. Press E to get up.'}
            {status === 'ready' && tour === null && chaha === 'stood' && 'You are standing by the chaha stall.'}
            {status === 'ready' && tour === null && isDriving && 'You are in the driver’s seat of the auto. Press W to go, S to stop and E to get out.'}
            {status === 'ready' && tour === null && ride === 'out' && 'You are standing beside the parked auto.'}
            {status === 'ready' && tour === null && !chaha && !ride && arrival && (inside ? `Inside ${place.title}.`
              : arrival === 'plaza' ? `${PLAZA.title}, ${PLAZA.label}.`
                : near === arrival && (cameOut ? `${PLAZA.title}. You are at the ${buildingById[arrival].title} door.` : `Arrived at ${buildingById[arrival].title}.`))}
          </p>
          {status === 'ready' && !inside && <p className="visually-hidden">A chaha stall selling tea and a parked auto-rickshaw stand on either side of the path to the Institute.</p>}
          {status === 'ready' && email && <EmailPrompt ref={setPrimary} email={email} />}
          {status === 'ready' && profile && (
            <a ref={setPrimary} className="universe-enter" href={profile.href} target="_blank" rel="noopener noreferrer" onPointerDown={keepWalking}>
              <kbd aria-hidden="true">E</kbd>Open {profile.label}<Arrow /><span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          )}
          {status === 'ready' && inside && !leaving && !email && !profile && (
            <button ref={setPrimary} type="button" className={spot ? 'universe-enter' : 'studio-button'} disabled={Boolean(open)}
              onClick={({ currentTarget }) => showBuilding(inside, pressedByKey.current ? null : currentTarget)}>
              <kbd aria-hidden="true">E</kbd>Read {spot ?? 'details'}
            </button>
          )}
          {status === 'ready' && inside && (
            <button ref={leaving ? setPrimary : undefined} type="button" className={leaving ? 'universe-enter' : 'studio-button'}
              disabled={Boolean(open)} onClick={() => go(inside, false, true)}>
              {leaving && <kbd aria-hidden="true">E</kbd>}Back to plaza
            </button>
          )}
          {status === 'ready' && entering && (
            <button ref={setPrimary} type="button" className="studio-button" onClick={() => finishEntering(false)}>
              <kbd aria-hidden="true">E</kbd>Skip
            </button>
          )}
          {status === 'ready' && !inside && !entering && !near && isOffered && !isAtBench && (
            <button ref={setPrimary} type="button" className="universe-enter" disabled={Boolean(open)} onPointerDown={keepWalking} onClick={sitDown}>
              <kbd aria-hidden="true">E</kbd>Sit for a chaha
            </button>
          )}
          {status === 'ready' && (chaha === 'going' || chaha === 'seated') && (
            <button ref={setPrimary} type="button" className="universe-enter" onPointerDown={keepWalking} onClick={getUp}>
              <kbd aria-hidden="true">E</kbd>Get up
            </button>
          )}
          {status === 'ready' && !inside && !entering && !near && isAutoNear && !isOffered && !isAtBench && !isDriving && (reducedMotion()
            ? <p className="universe-said">The auto stays parked while reduced motion is on.</p>
            : (
              <button ref={setPrimary} type="button" className="universe-enter" disabled={Boolean(open)} onPointerDown={keepWalking} onClick={getIn}>
                <kbd aria-hidden="true">E</kbd>Drive the auto
              </button>
            ))}
          {status === 'ready' && isDriving && (
            <>
              <button type="button" className="universe-enter" onPointerDown={keepWalking} onClick={() => steerAuto(ride !== 'going')}>
                <kbd aria-hidden="true">{ride === 'going' ? 'S' : 'W'}</kbd>{ride === 'going' ? 'Stop' : 'Go'}
              </button>
              <button ref={setPrimary} type="button" className="studio-button" onPointerDown={keepWalking} onClick={getOut}>
                <kbd aria-hidden="true">E</kbd>Get out
              </button>
            </>
          )}
          {status === 'ready' && !inside && !entering && !near && !isDriving && (
            <button type="button" className="studio-button" disabled={Boolean(open)} onClick={startTour}>60-second tour</button>
          )}
          {status === 'ready' && !inside && !entering && near && (
            <button ref={setPrimary} type="button" className="universe-enter" disabled={Boolean(open)} onClick={() => enter(near)}>
              <kbd aria-hidden="true">E</kbd>Enter {buildingById[near].title}
            </button>
          )}
          {status === 'ready' && !entering && !isDriving && (
            <button type="button" className="studio-button universe-chime" style={{ '--aura': auras[aura]!.css } as CSSProperties}
              disabled={Boolean(open)} onPointerDown={keepWalking} onClick={chime}>
              <kbd aria-hidden="true">C</kbd>Chime
            </button>
          )}
          {status === 'ready' && (
            <p className="universe-said" role="status">
              {(said === 'answered' || said === 'both') && !inside && 'Visitors chimed together, and the plaza answered. '}
              {(said === 'silent' || said === 'both') && 'Chimes make sound once Sound is on in Settings.'}
            </p>
          )}
        </div>
        {isTouring && (
          <TourCard ref={tourCard} index={tour} isPaused={isTourPaused} isWaiting={isHidden || paused || holdsTour}
            onPause={() => setTourPaused(!isTourPaused)} onNext={nextStop} onEnd={endTour} onReplay={startTour} />
        )}
        {status === 'ready' && !entering && !open && (
          <CityNote city={isLive && !inside ? city : null} others={others} canChime={!inside && !isDriving && crowd.canChime()} />
        )}
        <PlazaMap ref={map} near={inside ?? near} action={status === 'fallback' ? 'Open' : 'Travel to'} onVisit={visit} />
        {status === 'ready' && (
          <>
            <ControlsHint id="plaza-controls" shown={hint.shown} onToggle={hint.toggle}>
              {isDriving ? (
                <>
                  <span className="studio-keyboard-hint">Press W to go, S to stop and E to get out. Drag to look.</span>
                  <span className="studio-touch-hint">Tap Go and the auto follows the road round the plaza. Drag to look.</span>
                </>
              ) : (
                <>
                  <span className="studio-keyboard-hint">WASD or arrows to walk. {!inside && 'Shift to sprint. '}Drag to look. Press E {!inside ? 'at a door' : leaving ? 'to leave' : 'to read'}. Press C to chime.</span>
                  <span className="studio-touch-hint">{inside ? 'Drag the movement pad to walk up to a display.' : 'Tap a building to travel there. Drag the movement pad to walk.'}</span>
                </>
              )}
            </ControlsHint>
            {!inside && !entering && !open && !near && !isOffered && !isAtBench && !isAutoNear && !isDriving && tour === null && <TurnHint onClose={() => viewport.current?.focus({ preventScroll: true })} />}
            {/* The live region above names the place for screen readers. */}
            <p key={place.title} className="place-card" aria-hidden="true"
              onAnimationEnd={({ target, currentTarget }) => { if (target === currentTarget) setIntroduced(place.title); }}><strong>{place.title}</strong><span>{place.label}</span></p>
          </>
        )}
    </section>
  );
}
