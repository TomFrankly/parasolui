/**
 * `@parasolui/ui/a11y`: focus and screen reader wiring for an app's own controls: announce, focus on
 * entry and its return, the focus ring kept whole, a combobox's listbox, an inert background.
 */
export { announce, ANNOUNCE_CLEAR_MS, ANNOUNCE_DELAY_MS, clearAnnouncements, SR_ONLY_STYLE } from '../announce'
export type { AnnounceOptions } from '../announce'
export { comboboxProps, groupProps, listboxProps, listKeyMove, moveIndex, optionId, optionProps } from '../listbox-combobox'
export type { AriaAttrs, ListMove, MoveOptions } from '../listbox-combobox'
export { clearQuietFocus, ENTRY_TAKE_FROM, focusIsLost, focusOnEntry, initialFocus, isQuietFocus, QUIET_FOCUS_ATTR, takeQuietFocus } from '../initial-focus'
export type { EntryFocusOptions, InitialFocusOptions } from '../initial-focus'
export { deepActiveElement, focusAfterRemoval, focusBeside, focusFromKeyboard, focusWithFallback, rememberFocus, restoreFocusOnClose, restoreFocusTo, watchFocusKeys } from '../restore-focus'
export type { FocusReturnOptions } from '../restore-focus'
export { clippingAncestors, cuts, easesRing, fitFocusRing, FOCUS_FIT_ATTR, FOCUS_SOURCE_ATTR, installFocusFit, layoutIsMoving, ringElement, ringReach } from '../focus-fit'
export { cornerOf, FILLED_ROW, gapBetween, GLIDE_LAYER_ATTR, GLIDE_REGION, GLIDING_ATTR, installFocusGlide, KEY_WINDOW_MS, NEAR_PX, pieceTransforms, ringHost, ringRect, ringStyleOf, scrollerOf, toBox } from '../focus-glide'
export type { Box, FocusGlideOptions, RingLook } from '../focus-glide'
export { inertSiblings, inertWhile, isExtensionHost, pageModal } from '../inert'
