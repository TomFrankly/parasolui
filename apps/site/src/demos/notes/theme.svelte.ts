/**
 * The Notes demo's theme: the kit's theme state, which puts the theme on <html> (so the landing
 * page around the demo follows it too, through `.dark`) and remembers the choice the way the kit
 * does, in localStorage under the key below. System follows the computer's light or dark mode, as
 * the landing page does before any demo loads.
 */
import { createTheme } from '@parasolui/ui/theme'

export const theme = createTheme({ key: 'parasolui-site:theme', darkClass: true })
