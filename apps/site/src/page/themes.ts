/**
 * The themes the landing page offers: the ones every build of the kit lists. A theme with a
 * `channel` (insider or dev) is still listed only in insider and dev builds, so the page leaves it out.
 */
import { themeInfo, themes, type Theme } from '@parasolui/tokens/themes'

export const OFFERED: Theme[] = themes.filter((t) => !('channel' in themeInfo[t]))
