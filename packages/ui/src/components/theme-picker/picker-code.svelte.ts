/**
 * The theme picker's code (the gallery of themes, their swatches and the Look page's settings),
 * fetched the first time ThemeMenu's button is pointed at, focused, pressed or opened, so an app
 * that only shows the button carries only the button.
 */
import { loadLater } from '../../load-later.svelte'

export const themePicker = loadLater(() => import('./theme-picker.svelte'), 'The theme picker', (m) => m.default)
