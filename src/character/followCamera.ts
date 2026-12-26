import { clamp, damp, headingOf, mix, smoothstep, wrapAngle } from './locomotion.ts';

// Follow-camera maths. The canvases do the collision queries and own the Three.js camera.

const RECENTRE_DELAY = 0.7;
const DRAG_COOLDOWN = 1.6;
const RECENTRE_RATE = 0.95;

/** Swings the view behind the player. Any yaw change it did not make is a drag, which wins for a while. */
export type Recentre = { yaw: number; wait: number };
export function stepRecentre(state: Recentre, yaw: number, vx: number, vz: number, dt: number, enabled: boolean): Recentre {
  const dragged = Math.abs(yaw - state.yaw) > 1e-6;
  const speed = Math.hypot(vx, vz);
  const wait = dragged ? DRAG_COOLDOWN : speed < 0.6 ? Math.max(state.wait, RECENTRE_DELAY) : Math.max(0, state.wait - dt);
  if (!enabled || wait > 0) return { yaw, wait };
  const error = wrapAngle(headingOf(vx, vz) - yaw);
  // Only travel that is partly "forward" on screen recentres. Pure sidesteps would otherwise walk in circles.
  const forward = Math.max(0, Math.cos(error));
  return { yaw: yaw + Math.sin(error) * forward * RECENTRE_RATE * Math.min(1, speed / 2.5) * dt, wait };
}

/**
 * Boom length for this frame. `clear` is the wall on the boom itself and is never exceeded.
 * `beside` is the clearance just either side: it draws the camera in before the wall arrives.
 * `ahead` is the clearance where he is walking to, which the camera takes in full so that wall never snaps it in.
 */
export function stepBoom(length: number, clear: number, beside: number, dt: number, ahead = clear) {
  const goal = Math.min(ahead, mix(beside, clear, 0.45), clear);
  return Math.min(clear, damp(length, goal, goal < length ? 9 : 2.6, dt));
}

/** Shortest boom that still frames the player, and how the view searches for one. */
export const ROOMY = 2.1;
const SWING_STEP = 0.2;
const SWING_STEPS = 14;
/** Open view kept on both sides, so a small step cannot hide the player and door trim stays out of shot. */
const SWING_MARGIN = 0.2;

/**
 * How far round to stand when a wall is close behind, so the player never drops out of view.
 * `clearance` measures the boom at a given turn. `current` is the present swing, whose side it keeps.
 */
export function swingAside(clearance: (turn: number) => number, current: number) {
  const room = (turn: number) =>
    Math.min(clearance(turn), clearance(turn - SWING_MARGIN), clearance(turn + SWING_MARGIN));
  const straight = room(0);
  if (straight >= ROOMY) return 0;
  const preferred = Math.abs(current) > 0.05 ? Math.sign(current) : room(1) >= room(-1) ? 1 : -1;
  let best = { turn: 0, clear: straight };
  for (const side of [preferred, -preferred]) {
    for (let step = 1; step <= SWING_STEPS; step += 1) {
      const clear = room(side * step * SWING_STEP);
      if (clear > best.clear) best = { turn: side * step * SWING_STEP, clear };
      if (clear < ROOMY) continue;
      // Close in on the edge of the clear side, so the view glides instead of ticking round.
      let [blocked, open] = [step - 1, step];
      for (let half = 0; half < 5; half += 1) {
        const middle = (blocked + open) / 2;
        if (room(side * middle * SWING_STEP) >= ROOMY) open = middle; else blocked = middle;
      }
      return side * open * SWING_STEP;
    }
  }
  return best.turn;
}

/** Raises the camera as the boom shortens, so a wall behind the player never puts it inside the head. */
export const boomLift = (length: number) => 1 - smoothstep(length, 0.35, 1.35);

export const runningFov = (speed: number, walkSpeed: number, runSpeed: number) =>
  5 * clamp((speed - walkSpeed) / (runSpeed - walkSpeed), 0, 1);
