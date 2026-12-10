/**
 * `@parasolui/ui/overlay`: what menus, popovers and dialogs share, for an app that draws its own: where
 * they portal to, Esc for the top layer only, the room a modal leaves reachable, and the menu's classes.
 */
export { floatingLayer, parasolPortalTo, setShadcnPortalTarget } from '../portal'
export { anchorOf, kitRoom, roomAnchor } from '../kitRoom'
export type { RoomAnchor } from '../kitRoom'
export { modalRoom, releaseModalRoom } from '../modalRoom'
export { behindOpenMenu, blockBehindMenu, inMenu, MENU_OPEN_ATTR, onlyOwnPresses, OPEN_MENU_SELECTOR, openMenu } from '../openMenu'
export { ESC_LAYER, escClosedLayer, escLayerOpen, noteEscLayer, watchEscLayers } from '../esc-layer'
export { fixedFrameOf, toFixedFrame, VIEWPORT_FRAME } from '../fixedFrame'
export type { FixedFrame } from '../fixedFrame'
export { markPaperMenu, PAPER_MENU_SCOPE, paperMenu, paperScopeOf } from '../paper-menus'
export { MENU_SCALE_FROM, menuActionTextClass, menuBelowMaxWidthClass, menuDangerTextClass, menuIndicatorClass, menuIndicatorPadClass, menuItemClass, menuLabelClass, menuMaxWidthClass, menuMotionClass, menuOptionTextClass, menuPartClass, menuRowNameClass, menuRowValueClass, menuScrollClass, menuSearchClass, menuSeparatorClass, menuShortcutClass, menuSplitSurfaceClass, menuSurfaceClass, menuWideMaxWidthClass } from '../components/menu/menu.variants'
export type { MenuWidthProps } from '../components/menu/menu.variants'
