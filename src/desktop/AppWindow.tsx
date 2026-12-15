import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Dispatch, KeyboardEvent, PointerEvent } from 'react';
import { PortfolioContent } from '../apps/PortfolioContent';
import { desktopApps } from './apps';
import type { AppId } from './apps';
import { clampWindow } from './windows';
import type { DesktopWindow, Rect, Size, WindowAction } from './windows';

type Gesture = {
  pointerId: number;
  owner: HTMLElement;
  kind: 'move' | 'resize';
  x: number;
  y: number;
  origin: Rect;
  proposed: Rect;
};

function writeRect(element: HTMLElement, rect: Rect) {
  element.style.setProperty('--window-x', `${rect.x}px`);
  element.style.setProperty('--window-y', `${rect.y}px`);
  element.style.setProperty('--window-width', `${rect.width}px`);
  element.style.setProperty('--window-height', `${rect.height}px`);
}

function offsetRect(rect: Rect, bounds: Size, kind: Gesture['kind'], dx: number, dy: number) {
  return clampWindow(kind === 'move'
    ? { ...rect, x: rect.x + dx, y: rect.y + dy }
    : {
      ...rect,
      width: Math.min(bounds.width - rect.x, rect.width + dx),
      height: Math.min(bounds.height - rect.y, rect.height + dy),
    }, bounds);
}

export function AppWindow({ item, bounds, compact, active, order, dispatch, onDismiss, onMobileBack }: {
  item: DesktopWindow;
  bounds: Size;
  compact: boolean;
  active: boolean;
  order: number;
  dispatch: Dispatch<WindowAction>;
  onDismiss: (appId: AppId, action: 'minimize' | 'close') => void;
  onMobileBack: () => void;
}) {
  const windowElement = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const { appId, rect, mode } = item;
  const app = desktopApps[appId];

  useLayoutEffect(() => {
    if (windowElement.current) writeRect(windowElement.current, rect);
  }, [rect]);

  useEffect(() => {
    function cancel() {
      const pending = gesture.current;
      if (!pending) return false;
      gesture.current = null;
      if (pending.owner.hasPointerCapture(pending.pointerId)) pending.owner.releasePointerCapture(pending.pointerId);
      return true;
    }

    function onBlur() {
      if (cancel() && windowElement.current) writeRect(windowElement.current, rect);
    }

    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      cancel();
    };
  }, [bounds, compact, rect]);

  function begin(event: PointerEvent<HTMLElement>, kind: Gesture['kind']) {
    if (compact || mode !== 'normal' || event.button !== 0 || gesture.current) return;
    if (event.target instanceof Element && event.target.closest('button, a')) return;
    event.preventDefault();
    dispatch({ type: 'focus', appId });
    title.current?.focus({ preventScroll: true });
    const owner = event.currentTarget;
    owner.setPointerCapture(event.pointerId);
    gesture.current = {
      owner,
      kind,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      origin: rect,
      proposed: rect,
    };
  }

  function move(event: PointerEvent<HTMLElement>) {
    const pending = gesture.current;
    if (!pending || pending.pointerId !== event.pointerId) return;
    pending.proposed = offsetRect(pending.origin, bounds, pending.kind, event.clientX - pending.x, event.clientY - pending.y);
    if (windowElement.current) writeRect(windowElement.current, pending.proposed);
  }

  function end(event: PointerEvent<HTMLElement>, commit: boolean) {
    const pending = gesture.current;
    if (!pending || pending.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (pending.owner.hasPointerCapture(pending.pointerId)) pending.owner.releasePointerCapture(pending.pointerId);
    if (commit) dispatch({ type: 'place', appId, rect: pending.proposed });
    else if (windowElement.current) writeRect(windowElement.current, rect);
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLHeadingElement>) {
    if (compact || mode !== 'normal') return;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16],
    };
    const offset = arrows[event.key];
    if (!offset) return;
    event.preventDefault();
    dispatch({ type: 'place', appId, rect: offsetRect(rect, bounds, event.shiftKey ? 'resize' : 'move', ...offset) });
  }

  const gestures = {
    onPointerMove: move,
    onPointerUp: (event: PointerEvent<HTMLElement>) => end(event, true),
    onPointerCancel: (event: PointerEvent<HTMLElement>) => end(event, false),
    onLostPointerCapture: (event: PointerEvent<HTMLElement>) => end(event, false),
  };

  return (
    <section
      ref={windowElement}
      className="desktop-window"
      aria-labelledby={`window-${appId}`}
      data-active={active || undefined}
      data-mode={mode}
      style={{ zIndex: order }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        if (compact) onMobileBack();
        else onDismiss(appId, 'minimize');
      }}
      onFocusCapture={() => { if (!active) dispatch({ type: 'focus', appId }); }}
      onPointerDownCapture={() => { if (!active) dispatch({ type: 'focus', appId }); }}
    >
      <header className="window-bar" onPointerDown={(event) => begin(event, 'move')} {...gestures}>
        {compact && <button type="button" className="window-control" onClick={onMobileBack}>Back to apps</button>}
        <h4
          ref={title}
          id={`window-${appId}`}
          tabIndex={!compact && mode === 'normal' ? 0 : -1}
          onKeyDown={moveWithKeyboard}
          aria-describedby={!compact && mode === 'normal' ? 'window-keyboard-help' : undefined}
        >{app.title}</h4>
        {!compact && (
          <div className="window-actions">
            <button type="button" className="window-control" aria-label={`Minimize ${app.title}`} onClick={() => onDismiss(appId, 'minimize')}>
              <span aria-hidden="true" className="window-icon icon-minimize" />
            </button>
            <button type="button" className="window-control" aria-label={`${mode === 'maximized' ? 'Restore' : 'Maximize'} ${app.title}`} onClick={() => dispatch({ type: 'maximize', appId })}>
              <span aria-hidden="true" className="window-icon icon-maximize" />
            </button>
            <button type="button" className="window-control" aria-label={`Close ${app.title}`} onClick={() => onDismiss(appId, 'close')}>
              <span aria-hidden="true" className="window-icon icon-close" />
            </button>
          </div>
        )}
      </header>
      <div className="window-content">
        <PortfolioContent app={appId} />
        <a className="text-action" href={app.route}>Open {app.title} page</a>
      </div>
      {!compact && mode === 'normal' && (
        <div className="window-resize" aria-hidden="true" onPointerDown={(event) => begin(event, 'resize')} {...gestures} />
      )}
    </section>
  );
}
