import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { Input } from '../character/movement';

const StudioCanvas = lazy(() => import('../world/StudioCanvas'));
const moveKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

class StudioBoundary extends Component<{ onFailure: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

type Stage = 'waiting' | 'loading' | 'ready' | 'fallback';

export function StudioEntry() {
  const section = useRef<HTMLElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const activate = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; x: number; owner: HTMLElement } | null>(null);
  const joystick = useRef<{ id: number; owner: HTMLElement } | null>(null);
  const input = useRef<Input>({ active: false, keys: new Set(), stickX: 0, stickY: 0, yaw: 0 });
  const [stage, setStage] = useState<Stage>('waiting');
  const [active, setActive] = useState(false);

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

  const fail = useCallback(() => {
    if (input.current.active) section.current?.focus();
    release();
    setStage('fallback');
  }, [release]);

  const ready = useCallback(() => {
    setStage((current) => current === 'loading' ? 'ready' : current);
  }, []);

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    if (window.location.hash === '#studio') element.scrollIntoView();
    if (typeof window.IntersectionObserver !== 'function') {
      const start = window.setTimeout(() => setStage('loading'), 0);
      return () => window.clearTimeout(start);
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setStage((current) => current === 'waiting' ? 'loading' : current);
      } else if (input.current.active) {
        release();
      }
    }, { threshold: 0.25 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [release]);

  useEffect(() => {
    const onHidden = () => { if (document.hidden) release(); };
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [release]);

  useEffect(() => {
    if (stage !== 'loading') return;
    const timeout = window.setTimeout(fail, 12000);
    return () => window.clearTimeout(timeout);
  }, [stage, fail]);

  function activateControls() {
    input.current.active = true;
    setActive(true);
    viewport.current?.focus({ preventScroll: true });
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!input.current.active) return;
    if (event.key === 'Escape') {
      release();
      activate.current?.focus({ preventScroll: true });
      return;
    }
    if (!moveKeys.has(event.code) || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    input.current.keys.add(event.code);
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!input.current.active || event.button !== 0 || drag.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, owner: event.currentTarget };
  }

  function turnCamera(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || drag.current.id !== event.pointerId) return;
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

  return (
    <section ref={section} id="studio" className="studio" aria-labelledby="studio-title" tabIndex={-1}>
      <header className="studio-header">
        <h2 id="studio-title">Studio</h2>
        <a className="header-link" href="#quick-access">Quick Access</a>
      </header>
      <div className="studio-stage">
        {stage === 'waiting' && <p>Scroll here to load the greybox studio.</p>}
        {stage === 'loading' && <p role="status">Loading the studio…</p>}
        {stage === 'fallback' && <p role="status">The 3D studio is unavailable. <a href="#quick-access">Browse the portfolio</a>.</p>}
        {(stage === 'loading' || stage === 'ready') && (
          <div
            ref={viewport}
            tabIndex={-1}
            role="group"
            aria-label="Studio movement area"
            aria-describedby="studio-controls"
            className={active ? 'studio-view is-active' : 'studio-view'}
            onKeyDown={handleKey}
            onKeyUp={(event) => { input.current.keys.delete(event.code); }}
            onBlur={release}
            onPointerDown={startDrag}
            onPointerMove={turnCamera}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            onLostPointerCapture={stopDrag}
          >
            <StudioBoundary onFailure={fail}>
              <Suspense fallback={null}>
                <StudioCanvas input={input.current} onReady={ready} onFailure={fail} />
              </Suspense>
            </StudioBoundary>
          </div>
        )}
        {active && (
          <button
            type="button"
            className="studio-stick"
            tabIndex={-1}
            aria-label="Move with touch pad"
            onPointerDown={(event) => {
              if (joystick.current) return;
              event.preventDefault();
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
      </div>
      <div className="studio-toolbar">
        <p id="studio-controls">
          {active ? (
            <>
              <span className="studio-keyboard-hint">WASD or arrows to move. Drag to look. Esc to release.</span>
              <span className="studio-touch-hint">Drag the movement pad to walk. Drag the view to look.</span>
            </>
          ) : 'Greybox preview with a placeholder character.'}
        </p>
        {stage === 'ready' && (
          <button
            ref={activate}
            className="studio-button"
            type="button"
            onPointerDown={(event) => { if (active) event.preventDefault(); }}
            onClick={() => {
              if (active) {
                release();
                activate.current?.focus({ preventScroll: true });
              } else {
                activateControls();
              }
            }}
          >
            {active ? 'Release movement' : 'Enable movement'}
          </button>
        )}
      </div>
    </section>
  );
}
