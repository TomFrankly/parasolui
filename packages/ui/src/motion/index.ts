/**
 * `@parasolui/ui/motion`: the kit's motion as functions and attachments: open and close, travel, rise,
 * leave, swap, reorder, FLIP, the theme reveal and the reduced-motion check.
 */
export { disclose, discloseAttach } from './disclose.svelte'
export { paneEasing } from './easing.svelte'
export { EASE_IN, EASE_OUT, flip, layoutScale, motionEnabled, placesOf, playFlip, playResize, resolveEasing, revealFromTop, revealMs, snapshotResize, tokenMs } from './flip'
export type { Place, ResizeSnapshot } from './flip'
export { leaveMenu, menuLeaveMs } from './leave'
export { appMotionReduced, MOTION_ATTR, motionReduced, osMotionReduced, setMotion } from './reduced'
export type { MotionMode } from './reduced'
export { ITEM_SELECTOR, playReorder, reorderKey, snapshotItems, STAGGER_CAP_MS, STAGGER_RISE_PX, STAGGER_STEP_MS, staggerIn, stopReorder } from './reorder'
export type { ItemSnapshot } from './reorder'
export { followers, reveal } from './reveal'
export type { RevealParams } from './reveal'
export { RISE_FROM, RISE_STEP, riseDuration, sheetRise } from './rise'
export { REFLOW, SWAP_CLASS, swapLayout } from './swap'
export { REVEAL_CLASS, revealOrigin, revealRadius, revealTheme } from './theme-reveal'
export type { RevealFrom } from './theme-reveal'
export { bezier, EXIT_FACTOR, TRAVEL_MS_PER_PX, travelDuration } from './travel'
export type { Step } from './travel'
