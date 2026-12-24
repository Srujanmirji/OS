// Copied from art/exports/studio/avatar-motion.json: metres one full left/right cycle covers, and how far
// a turn clip turns. scripts/check-character-production.mjs fails if they drift apart.
export const STRIDE_LENGTH = 1.3579;
export const RUN_STRIDE = 2.2846;
export const TURN_ANGLE = Math.PI / 2;

// The exported seat clips use 0.43 m leg segments, a 0.95 m hip pivot,
// and level soles. Keep a small margin during the folded part of the arc.
export function avatarSeatOffset(amount: number, seatHeight: number) {
  if (amount <= 0) return 0;
  const footClearance = -0.95 + 0.43 * Math.cos(1.49 * amount) + 0.43 * Math.cos(0.71 * amount) + 0.09;
  const midArcMargin = 0.015 * Math.sin(Math.PI * amount);
  return Math.max(amount * (seatHeight - 0.95), footClearance + midArcMargin);
}

/** Frame order: physics moves the body, the canvas turns it and frames it, then the avatar is posed. */
export const AVATAR_FRAME = { physics: -3, body: -2, pose: -1 };
