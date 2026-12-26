import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode, RefObject } from 'react';
import type { Input } from '../character/movement';
import { isArriving, transition } from '../interactions/sequence';
import type { Advance, Phase, Sequence } from '../interactions/sequence';
import { Arrow } from '../app/Arrow';
import type { Interaction } from '../world/StudioCanvas';
import { prepareUniverse, SrujanUniverse } from '../universe/SrujanUniverse';
import { dataSaving, useStudioQuality } from '../preferences/useStudioQuality';
import { readsLiveSky, saveSky } from '../preferences/sky';
import { parseQuality } from '../preferences/quality';
import { readsCompany, saveCompany } from '../preferences/company';
import { readAura, saveAura } from '../preferences/aura';
import { auras } from '../presence/aura';
import { relay } from '../presence/crowd';
import { useStudioClimate } from '../universe/useLiveCity';
import type { useStudioSound } from './useStudioSound';
import { ControlsHint, useControlsHint } from './ControlsHint';

const StudioCanvas = lazy(() => import('../world/StudioCanvas'));
const moveKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyR']);

class StudioBoundary extends Component<{ onFailure: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

// Real-time limit for a stalled phase. A slow renderer needs several seconds for each clip and for the walk across the room.
const WATCHDOG_MS = 12000;
/** A slow line needs longer: the code arrives first, and then the scene waits for its art. */
const LOADING_LIMIT_MS = 30000;

const phaseMessages: Partial<Record<Phase, string>> = {
  align: 'Moving to the chair…',
  sit: 'Taking a seat…',
  boot: 'Starting SRUJAN OS…',
  handoff: 'Opening Srujan Universe…',
  exit: 'Returning to the studio…',
};

export function StudioEntry({ world: section, sound: { enabled: sound, toggle: toggleSound, boot } }: {
  world: RefObject<HTMLElement | null>;
  sound: ReturnType<typeof useStudioSound>;
}) {
  const [inView, setInView] = useState(false);
  const [hidden, setHidden] = useState(() => document.hidden);
  const { mode, quality, chooseQuality, reportSample } = useStudioQuality();
  const [isLive, setLive] = useState(readsLiveSky);
  const [aura, setAura] = useState(readAura);
  const [meetsVisitors, setMeetsVisitors] = useState(readsCompany);
  const climate = useStudioClimate(isLive);
  const computerSign = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const activate = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; x: number; owner: HTMLElement } | null>(null);
  const joystick = useRef<{ id: number; owner: HTMLElement } | null>(null);
  const input = useRef<Input>({ active: false, keys: new Set(), stickX: 0, stickY: 0, yaw: 0 });
  const sequence = useRef<Sequence>({ phase: 'waiting', token: 0 });
  const [stage, setStage] = useState<Phase>('waiting');
  const pcEligible = useRef(false);
  const [eligible, setEligible] = useState(false);
  const [hint, setHint] = useState('');
  const [propFallback, setPropFallback] = useState(false);
  const remindPropFallback = useCallback(() => setPropFallback(true), []);
  const actions = useRef<HTMLDivElement>(null);
  const restoreControls = useRef(false);
  const returnToEntry = useRef(false);
  const reducedMotion = useRef(false);
  const [active, setActive] = useState(false);
  /** The visitor asked for the guided tour, so the plaza opens with it. */
  const [wantsTour, setWantsTour] = useState(false);
  /** An open Settings menu holds the tour. The menu goes away during the walk to the desk, and is closed when it returns. */
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const settings = useCallback(() => () => setSettingsOpen(false), []);
  const help = useControlsHint('studio', active && stage === 'explore');

  const release = useCallback(() => {
    const controls = input.current;
    controls.active = false;
    controls.keys.clear();
    controls.stickX = controls.stickY = 0;

    for (const pointer of [drag, joystick]) {
      const captured = pointer.current;
      pointer.current = null;
      if (captured?.owner.hasPointerCapture(captured.id)) {
        captured.owner.releasePointerCapture(captured.id);
      }
    }
    setActive(false);
  }, []);

  const advance = useCallback<Advance>((event) => {
    const current = sequence.current;
    const next = transition(current, event);
    if (next === current) return;
    sequence.current = next;
    if (event.type === 'exit') restoreControls.current = true;
    if (event.type === 'start') {
      // Cancelling a one-click entry goes back to the entry buttons, not into walking.
      restoreControls.current = input.current.active;
      setHint('');
      setWantsTour(false);
      release();
      viewport.current?.focus({ preventScroll: true });
    }
    setStage(next.phase);
  }, [release]);

  const interaction = useMemo<Interaction>(() => ({
    read: () => sequence.current,
    advance,
    eligibility: (value) => {
      pcEligible.current = value;
      setEligible(value);
      if (value) setHint('');
    },
    isEligible: () => pcEligible.current,
    hint: setHint,
    powerCue: boot,
    request: null,
    reducedMotion: () => reducedMotion.current,
  }), [advance, boot]);

  const fail = useCallback(() => {
    if (section.current?.contains(document.activeElement)) section.current.focus({ preventScroll: true });
    restoreControls.current = false;
    release();
    advance({ type: 'fail' });
  }, [advance, release]);

  const ready = useCallback(() => advance({ type: 'ready' }), [advance]);

  const interrupt = useCallback(() => {
    release();
    restoreControls.current = false;
    advance({ type: 'cancel' });
  }, [advance, release]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { reducedMotion.current = media.matches; };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  // Before paint, so the entry overlay never flashes between a return and walking.
  useLayoutEffect(() => {
    if (stage === 'exit') viewport.current?.focus({ preventScroll: true });
    if (stage !== 'explore') return;
    if (restoreControls.current) {
      restoreControls.current = false;
      returnToEntry.current = false;
      viewport.current?.focus({ preventScroll: true });
      input.current.active = true;
      setActive(true);
    } else if (!active && returnToEntry.current) {
      returnToEntry.current = false;
      activate.current?.focus({ preventScroll: true });
    }
  }, [stage, active]);

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    if (window.location.hash === '#studio') element.scrollIntoView();
    if (typeof window.IntersectionObserver !== 'function') {
      const start = window.setTimeout(() => {
        setInView(true);
        advance({ type: 'load' });
      }, 0);
      return () => window.clearTimeout(start);
    }

    const observer = new IntersectionObserver(([entry]) => {
      const visible = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.025);
      setInView(visible);
      if (visible) {
        advance({ type: 'load' });
      } else {
        interrupt();
      }
    }, { threshold: [0, 0.025] });
    observer.observe(element);
    return () => observer.disconnect();
  }, [advance, interrupt]);

  useEffect(() => {
    const onHidden = () => {
      setHidden(document.hidden);
      if (document.hidden) interrupt();
    };
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('blur', interrupt);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [interrupt]);

  useEffect(() => {
    if (stage !== 'exit') return;
    const { token } = sequence.current;
    // The render loop normally completes the return. A suspended canvas
    // must still release the transition and give control back to the page.
    const timeout = window.setTimeout(() => advance({ type: 'complete', phase: 'exit', token }), 4000);
    return () => window.clearTimeout(timeout);
  }, [stage, advance]);

  useEffect(() => {
    if (hidden || !inView || stage === 'waiting' || stage === 'explore' || stage === 'fallback' || stage === 'universe' || stage === 'exit') return;
    const timeout = window.setTimeout(fail, stage === 'loading' ? LOADING_LIMIT_MS : WATCHDOG_MS);
    return () => window.clearTimeout(timeout);
  }, [stage, fail, hidden, inView]);

  function fillScreen() {
    section.current?.scrollIntoView({ behavior: reducedMotion.current ? 'auto' : 'smooth' });
  }

  function stopWalking() {
    returnToEntry.current = true;
    release();
  }

  function activateControls() {
    fillScreen();
    input.current.active = true;
    setActive(true);
    viewport.current?.focus({ preventScroll: true });
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!input.current.active) return;
    if (event.code === 'KeyE' && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      interaction.request?.();
      return;
    }
    if (!moveKeys.has(event.code) || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    help.moved();
    input.current.keys.add(event.code);
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!input.current.active || event.button !== 0 || drag.current) return;
    event.preventDefault();
    drag.current = { id: event.pointerId, x: event.clientX, owner: event.currentTarget };
  }

  function turnCamera(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || drag.current.id !== event.pointerId) return;
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      if (Math.abs(event.clientX - drag.current.x) < 5) return;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    input.current.yaw -= (event.clientX - drag.current.x) * 0.009;
    drag.current.x = event.clientX;
  }

  function stopDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  function steer(event: PointerEvent<HTMLButtonElement>) {
    if (!input.current.active || joystick.current?.id !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    input.current.stickX = (event.clientX - bounds.left - bounds.width / 2) / (bounds.width / 2);
    input.current.stickY = (event.clientY - bounds.top - bounds.height / 2) / (bounds.height / 2);
  }

  function stopSteering(event: PointerEvent<HTMLButtonElement>) {
    if (joystick.current?.id !== event.pointerId) return;
    joystick.current = null;
    input.current.stickX = input.current.stickY = 0;
  }

  function skip() {
    restoreControls.current = false;
    advance({ type: 'skip' });
  }

  function enter() {
    fillScreen();
    interaction.request?.(true);
  }

  /** Straight to the plaza, without the walk to the chair. */
  function takeTour() {
    fillScreen();
    interaction.request?.(true);
    if (!isArriving(sequence.current.phase)) return;
    setWantsTour(true);
    skip();
  }

  function handleShortcut(event: KeyboardEvent<HTMLElement>) {
    if (isArriving(stage) && event.code === 'KeyE' && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      skip();
      return;
    }
    if (active && stage === 'explore' && help.onKey(event)) return;
    if (event.key !== 'Escape') return;
    if (stage === 'universe') advance({ type: 'exit' });
    else if (stage === 'explore' && input.current.active) stopWalking();
    else {
      returnToEntry.current = stage in phaseMessages;
      advance({ type: 'cancel' });
    }
  }

  const hasWorld = stage !== 'waiting' && stage !== 'fallback';
  const inUniverse = stage === 'universe';
  const atEntry = stage === 'waiting' || stage === 'loading' || (stage === 'explore' && !active);
  // Phones keep the lighter plaza unless the visitor asks for High.
  const plazaQuality = mode === 'auto' && window.matchMedia('(pointer: coarse)').matches ? 'low' : quality;

  // Fetched once the studio stands, so the plaza opens finished however quickly the visitor goes. On a metered line it waits for the click.
  useEffect(() => {
    if (stage === 'align' || (stage === 'explore' && !dataSaving())) prepareUniverse(plazaQuality);
  }, [stage, plazaQuality]);

  return (
    <section
      ref={section} id="studio" className="studio" aria-labelledby="studio-title" tabIndex={-1}
      data-entry={atEntry || undefined} onKeyDown={handleShortcut}
    >
      <header className="studio-bar">
        <h2 id="studio-title">Srujan Universe</h2>
        {(stage === 'explore' || inUniverse) && (
          <details
            ref={settings}
            className="studio-settings"
            onToggle={(event) => setSettingsOpen(event.currentTarget.open)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || !event.currentTarget.open) return;
              event.stopPropagation();
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary')?.focus();
            }}
          >
            <summary>Settings</summary>
            <div className="studio-preferences" role="group" aria-label="Studio settings">
              <label htmlFor="studio-quality">Graphics quality</label>
              <select id="studio-quality" value={mode} onChange={(event) => chooseQuality(parseQuality(event.target.value))}>
                <option value="auto">Auto</option>
                <option value="low">Low</option>
                <option value="high">High</option>
              </select>
              <label htmlFor="plaza-sky">Sky outside</label>
              <select id="plaza-sky" value={isLive ? 'live' : 'dusk'} onChange={(event) => {
                const live = event.target.value === 'live';
                setLive(live);
                saveSky(live);
              }}>
                <option value="live">Live time and weather</option>
                <option value="dusk">Always dusk</option>
              </select>
              {relay && (
                <>
                  <label htmlFor="plaza-visitors">Other visitors</label>
                  <select id="plaza-visitors" value={meetsVisitors ? 'shared' : 'alone'} onChange={(event) => {
                    const isShared = event.target.value === 'shared';
                    setMeetsVisitors(isShared);
                    saveCompany(isShared);
                  }}>
                    <option value="shared">See each other</option>
                    <option value="alone">Explore alone</option>
                  </select>
                </>
              )}
              <label htmlFor="plaza-aura">Your light</label>
              <select id="plaza-aura" value={aura} onChange={(event) => {
                const next = Number(event.target.value);
                setAura(next);
                saveAura(next);
              }}>
                {auras.map(({ name }, index) => <option key={name} value={index}>{name}</option>)}
              </select>
              <button type="button" className="studio-button" aria-pressed={sound} onClick={toggleSound}>
                Sound
              </button>
              {isLive && <p className="studio-credit">Live weather by <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo<span className="visually-hidden"> (opens in a new tab)</span></a></p>}
            </div>
          </details>
        )}
        <a className="bar-action" href="#quick-access">Skip to info</a>
        {inUniverse && (
          <button type="button" className="bar-action" onClick={() => advance({ type: 'exit' })}>Leave</button>
        )}
      </header>
      {hasWorld && (
        <div
          ref={viewport}
          tabIndex={-1}
          role="group"
          aria-hidden={inUniverse || undefined}
          aria-label="Studio movement area"
          aria-describedby="studio-controls"
          className={active ? 'studio-view is-active' : 'studio-view'}
          onKeyDown={handleKey}
          onKeyUp={(event) => { input.current.keys.delete(event.code); }}
          onBlur={(event) => {
            // The walking buttons unmount with the controls, so hand their focus on.
            if (actions.current?.contains(event.relatedTarget)) returnToEntry.current = true;
            release();
          }}
          onPointerDown={startDrag}
          onPointerMove={turnCamera}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
          onLostPointerCapture={stopDrag}
        >
          <StudioBoundary onFailure={fail}>
            <Suspense fallback={null}>
              <StudioCanvas
                input={input.current} interaction={interaction} climate={climate} quality={quality}
                paused={inUniverse || hidden || !inView}
                adaptive={mode === 'auto' && stage === 'explore'} reportQuality={reportSample}
                onReady={ready} onFailure={fail} onPropFailure={remindPropFallback} computerSign={computerSign}
              />
            </Suspense>
          </StudioBoundary>
        </div>
      )}
      {inUniverse && (
        <SrujanUniverse
          isLive={isLive}
          aura={aura}
          meetsVisitors={meetsVisitors}
          startsTour={wantsTour}
          holdsTour={isSettingsOpen}
          paused={hidden || !inView}
          quality={plazaQuality}
          adaptive={mode === 'auto'}
          reportQuality={reportSample}
          reducedMotion={interaction.reducedMotion}
        />
      )}
      {stage === 'fallback' && (
        <p className="studio-phase" role="status">The 3D studio is unavailable. <a href="#quick-access">Skip to info</a>.</p>
      )}
      {phaseMessages[stage] && <p className="studio-phase" role="status">{phaseMessages[stage]}</p>}
      {isArriving(stage) && (
        <button type="button" className="studio-button studio-skip" onClick={skip}><kbd aria-hidden="true">E</kbd>Skip</button>
      )}
      {atEntry && (
        <div className="studio-entry">
          <p className="studio-entry-name">Step inside.</p>
          <p>Walk to the workstation to explore my work.</p>
          {stage === 'waiting' && <p className="studio-entry-wait">Scroll here to load the studio.</p>}
          {stage === 'loading' && <p className="studio-entry-wait" role="status">Loading the studio…</p>}
          {stage === 'explore' && (
            <div className="studio-entry-actions">
              <button
                ref={activate} type="button" className="studio-enter"
                onClick={enter}
              >
                Start exploring <Arrow />
              </button>
              <button type="button" className="studio-walk" onClick={takeTour}>Take a 60-second tour</button>
              <button type="button" className="studio-walk" onClick={activateControls}>Walk there myself</button>
            </div>
          )}
        </div>
      )}
      {stage === 'explore' && (
        <div ref={computerSign} className="computer-sign">
          {active
            ? <span aria-hidden="true" data-near={eligible || undefined}><kbd>E</kbd>Use computer</span>
            : <button type="button" onClick={enter}>Use computer</button>}
          <Arrow down />
        </div>
      )}
      {active && stage === 'explore' && (
        <button
          type="button"
          className="studio-stick"
          tabIndex={-1}
          aria-label="Move with touch pad"
          onPointerDown={(event) => {
            if (joystick.current) return;
            event.preventDefault();
            help.moved();
            event.currentTarget.setPointerCapture(event.pointerId);
            joystick.current = { id: event.pointerId, owner: event.currentTarget };
            steer(event);
          }}
          onPointerMove={steer}
          onPointerUp={stopSteering}
          onPointerCancel={stopSteering}
          onLostPointerCapture={stopSteering}
        >
          Move
        </button>
      )}
      {stage === 'explore' && (
        <div className="studio-hud">
          <p className="studio-feedback" role="status">{hint || (active && eligible ? 'Computer in reach.' : '')}</p>
          {!active && propFallback && <p className="world-hint">Some studio art could not load. Using greybox pieces.</p>}
          {active && (
            <div ref={actions} className="studio-actions">
              <button
                type="button" className="studio-button"
                onPointerDown={(event) => event.preventDefault()} onClick={stopWalking}
              >
                Release movement
              </button>
              <button
                type="button"
                className="studio-button"
                data-available={eligible || undefined}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => interaction.request?.()}
              >
                Use computer
              </button>
            </div>
          )}
        </div>
      )}
      {active && stage === 'explore' && (
        <ControlsHint id="studio-controls" shown={help.shown} onToggle={help.toggle}>
          <span className="studio-keyboard-hint">WASD or arrows to walk. Hold Shift to run. Q/R to turn in place. Drag to look. E to use the computer. Esc to release.</span>
          <span className="studio-touch-hint">Drag the movement pad to walk. Drag the view to look.</span>
        </ControlsHint>
      )}
    </section>
  );
}
