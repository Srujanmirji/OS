import { useLayoutEffect, useReducer, useRef, useState } from 'react';
import { AppWindow } from '../desktop/AppWindow';
import { desktopApps } from '../desktop/apps';
import type { AppId } from '../desktop/apps';
import { reduceWindows } from '../desktop/windows';

const appIds = Object.keys(desktopApps) as AppId[];

export function GuestDesktop({ visible, exit }: { visible: boolean; exit: () => void }) {
  const exitButton = useRef<HTMLButtonElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const [state, dispatch] = useReducer(reduceWindows, { items: [], bounds: { width: 640, height: 360 } });
  const [compact, setCompact] = useState(false);
  const [mobileApp, setMobileApp] = useState<AppId | null>(null);

  useLayoutEffect(() => {
    if (!visible || !workspace.current) return;
    const element = workspace.current;
    function measure() {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (!width || !height) return;
      const narrow = width < 640;
      setCompact(narrow);
      if (!narrow) dispatch({ type: 'bounds', bounds: { width, height } });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    exitButton.current?.focus({ preventScroll: true });
    return () => observer.disconnect();
  }, [visible]);

  const active = state.items.filter(({ mode }) => mode !== 'minimized').at(-1)?.appId;
  const mobileWindow = compact ? mobileApp : null;

  function focusDock(appId: AppId) {
    requestAnimationFrame(() => {
      dock.current?.querySelector<HTMLButtonElement>(`[data-launch="${appId}"]`)?.focus({ preventScroll: true });
    });
  }

  function open(appId: AppId) {
    dispatch({ type: 'open', appId });
    setMobileApp(appId);
    requestAnimationFrame(() => {
      workspace.current?.querySelector<HTMLElement>(`#window-${appId}`)?.focus({ preventScroll: true });
    });
  }

  function dismiss(appId: AppId, action: 'minimize' | 'close') {
    dispatch({ type: action, appId });
    if (mobileApp === appId) setMobileApp(null);
    focusDock(appId);
  }

  return (
    <section className="guest-desktop" hidden={!visible} aria-labelledby="guest-title" data-compact={compact || undefined}>
      <header className="desktop-topbar">
        <h3 id="guest-title">SRUJAN OS</h3>
        <button ref={exitButton} className="studio-button" type="button" onClick={exit}>Exit to studio</button>
      </header>
      <div className="desktop-workspace" ref={workspace}>
        <span id="window-keyboard-help" className="desktop-instructions">Use arrow keys on a window title to move it, or hold Shift and use arrows to resize.</span>
        {appIds.map((appId) => {
          const order = state.items.findIndex((item) => item.appId === appId);
          const item = state.items[order];
          if (!item || item.mode === 'minimized' || (compact && appId !== mobileWindow)) return null;
          return (
            <AppWindow
              key={appId}
              item={item}
              order={order + 1}
              active={compact || appId === active}
              bounds={state.bounds}
              compact={compact}
              dispatch={dispatch}
              onDismiss={dismiss}
              onMobileBack={() => { setMobileApp(null); focusDock(appId); }}
            />
          );
        })}
      </div>
      <div ref={dock} className="desktop-dock" hidden={Boolean(mobileWindow)}>
        <nav aria-label="Guest desktop apps">
          {appIds.map((appId) => (
            <button
              key={appId}
              type="button"
              data-launch={appId}
              aria-current={active === appId && !compact ? 'true' : undefined}
              onClick={() => open(appId)}
            >{desktopApps[appId].title}</button>
          ))}
        </nav>
      </div>
    </section>
  );
}
