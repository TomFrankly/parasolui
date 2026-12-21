/**
 * The bench's theme options, read by both the Vite plugin (vite.config.ts, whose boot script puts the saved theme on
 * the page before it paints) and createTheme (App.svelte), so the two can't disagree.
 */
import type { ThemeOptions } from '@parasolui/ui/theme'

export const THEME = {
	key: 'parasol-bench:theme',
	/** What a visitor who has never picked a theme sees: the site's default too (apps/site/src/theme-options.ts). */
	fallback: 'warmStudioDark',
	darkClass: true,
	/** Only a pick is saved, so a visitor who never picked one gets a later default too. */
	store: 'changes',
} satisfies ThemeOptions
