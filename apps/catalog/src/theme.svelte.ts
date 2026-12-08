/**
 * The catalog's theme: the kit's theme state (@parasolui/ui/theme.svelte), remembered under the
 * catalog's key. It applies the saved theme as soon as it's made. The sidebar's Theme item opens
 * the kit's ThemePicker over it.
 */
import { createTheme, type ThemeChoice } from '@parasolui/ui/theme.svelte'

export type Choice = ThemeChoice

export const theme = createTheme({ key: 'parasol-catalog:theme' })
