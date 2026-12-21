/**
 * The Notes demo's theme: the kit's theme state, which puts the theme on <html> (so the landing
 * page around the demo follows it too, through `.dark`) and remembers the choice the way the kit
 * does, in localStorage under the site's key (theme-options.ts). With nothing picked it is the
 * site's default, the theme the page's boot script put on before the first paint.
 */
import { createTheme } from '@parasolui/ui/theme'
import { SITE_THEME } from '../../theme-options'

export const theme = createTheme(SITE_THEME)
