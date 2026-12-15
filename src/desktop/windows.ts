import { desktopApps } from './apps';
import type { AppId } from './apps';

export type Size = { width: number; height: number };
export type Rect = Size & { x: number; y: number };
type VisibleMode = 'normal' | 'maximized';

export type DesktopWindow = {
  appId: AppId;
  rect: Rect;
  restoreRect: Rect;
  mode: VisibleMode | 'minimized';
  resumeMode: VisibleMode;
};

export type Windows = {
  // Back-to-front order. The last visible window is active.
  items: DesktopWindow[];
  bounds: Size;
};

export type WindowAction =
  | { type: 'bounds'; bounds: Size }
  | { type: 'close' | 'open' | 'focus' | 'minimize' | 'maximize'; appId: AppId }
  | { type: 'place'; appId: AppId; rect: Rect };

const minimum = { width: 280, height: 180 };

export function clampWindow(rect: Rect, bounds: Size): Rect {
  const width = Math.min(bounds.width, Math.max(minimum.width, rect.width));
  const height = Math.min(bounds.height, Math.max(minimum.height, rect.height));
  return {
    width,
    height,
    x: Math.min(Math.max(0, rect.x), bounds.width - width),
    y: Math.min(Math.max(0, rect.y), bounds.height - height),
  };
}

function fillBounds(bounds: Size): Rect {
  return { x: 0, y: 0, ...bounds };
}

function bringForward(items: DesktopWindow[], current: DesktopWindow) {
  return [...items.filter(({ appId }) => appId !== current.appId), current];
}

function restoreWindow(current: DesktopWindow, bounds: Size): DesktopWindow {
  const normal = clampWindow(current.restoreRect, bounds);
  return {
    ...current,
    mode: current.resumeMode,
    rect: current.resumeMode === 'maximized' ? fillBounds(bounds) : normal,
    restoreRect: normal,
  };
}

export function reduceWindows(state: Windows, action: WindowAction): Windows {
  if (action.type === 'bounds') {
    const { bounds } = action;
    if (bounds.width === state.bounds.width && bounds.height === state.bounds.height) return state;
    return {
      bounds,
      items: state.items.map((item) => {
        const restoreRect = clampWindow(item.restoreRect, bounds);
        const mode = item.mode === 'minimized' ? item.resumeMode : item.mode;
        return { ...item, restoreRect, rect: mode === 'maximized' ? fillBounds(bounds) : restoreRect };
      }),
    };
  }

  const { appId } = action;
  const { items, bounds } = state;
  const current = items.find((item) => item.appId === appId);

  if (!current) {
    if (action.type !== 'open') return state;
    const size = desktopApps[appId].size;
    const offset = items.length * 24;
    const rect = clampWindow({
      ...size,
      x: Math.max(20, (bounds.width - size.width) * 0.28) + offset,
      y: Math.max(12, (bounds.height - size.height) * 0.35) + offset,
    }, bounds);
    return { ...state, items: [...items, { appId, rect, restoreRect: rect, mode: 'normal', resumeMode: 'normal' }] };
  }

  switch (action.type) {
    case 'open':
    case 'focus': {
      const next = current.mode === 'minimized' ? restoreWindow(current, bounds) : current;
      if (next === current && items.at(-1) === current) return state;
      return { ...state, items: bringForward(items, next) };
    }
    case 'close':
      return { ...state, items: items.filter((item) => item !== current) };
    case 'minimize':
      return {
        ...state,
        items: items.map((item) => item === current ? { ...item, mode: 'minimized' } : item),
      };
    case 'maximize': {
      if (current.mode === 'minimized') return state;
      const mode = current.mode === 'maximized' ? 'normal' : 'maximized';
      const next: DesktopWindow = {
        ...current,
        mode,
        resumeMode: mode,
        rect: mode === 'maximized' ? fillBounds(bounds) : clampWindow(current.restoreRect, bounds),
      };
      return { ...state, items: bringForward(items, next) };
    }
    case 'place': {
      if (current.mode !== 'normal') return state;
      const rect = clampWindow(action.rect, bounds);
      return { ...state, items: bringForward(items, { ...current, rect, restoreRect: rect }) };
    }
  }
}
