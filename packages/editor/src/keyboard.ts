/**
 * `@parasolui/editor/keyboard`: what a native shell (a web view in an iOS or Android app) tells the
 * editor about its on-screen keyboard. `setKeyboardInset(px)` reports the keyboard's height, so
 * the keyboard toolbar, the format bar and the `/` menu dock on its top edge where the visual
 * viewport doesn't shrink for it.
 */
export { keyboardInset, setKeyboardInset } from '@parasolui/ui/viewport';
