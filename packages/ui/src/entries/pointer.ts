/**
 * `@parasolui/ui/pointer`: pointer handling the kit's controls share: intent before a hover or a row
 * change counts, a click outside, a press however it ends, number drags and hold to confirm.
 */
export { isRealPointerMove, POINTER_IDLE_ATTR, POINTER_IDLE_SCROLL, POINTER_INTENT_ROWS, pointerIntent, trackPointer, watchPointerIntent } from '../pointer-intent'
export type { PointerIntentHandle, PointerIntentOptions } from '../pointer-intent'
export { hoverIntent, PREFETCH_DELAY_MS, prefetchIntent } from '../hover-intent'
export type { HoverIntentOptions } from '../hover-intent'
export { isReleased, watchPointerEnd } from '../pointer-end'
export { clickAway } from '../click-away'
export { clamp, dragPoint, dragStep, dragTravel, fine, FINE, fineStep, LOG_SPAN_PX, logDrag, logRound, modKey, onStep, roundStep, scaleOf, scrub, snaps } from '../scrub'
export type { DragKeys, PointAxis, Scale, ScrubOptions } from '../scrub'
export { HOLD_ARMED_MS, HOLD_MS, holdToConfirm } from '../hold-confirm'
export type { HoldOptions } from '../hold-confirm'
