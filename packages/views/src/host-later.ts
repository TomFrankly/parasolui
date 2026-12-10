/**
 * The parts of ViewHost that load after the view: they are fetched while the browser is idle
 * once the view has drawn (`whenIdle`), or at once when one is wanted first, so the view's first
 * load carries only what draws its rows.
 */
import { lazy } from './parts/lazy.svelte'

export const hostDialogs = lazy(() => import('./host-dialogs'), "The view's menus and dialogs")
export const rowPages = lazy(() => import('./row-pages'), "The row's page")
export const toolbarPanels = lazy(() => import('./toolbar/panels'), "The toolbar's panels")
