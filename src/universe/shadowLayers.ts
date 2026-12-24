/** Three draws a shadow map from its camera's own layers once any above 0 is on, so casters can be drawn in turns. */
export const STILL_CASTER = 2;
export const MOVING_CASTER = 1;
/** Goes up whenever the still casters change, which is when the campus model arrives or swaps tier. */
export const still = { version: 0 };
