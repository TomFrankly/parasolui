/**
 * The site's theme: the landing page's, and the docs' too (apps/docs/src/theme-options.ts), so the whole site, served on
 * one origin, shares one theme. Read by the page's boot script (vite.config.ts, which puts the theme on <html> before
 * the first paint) and by createTheme (demos/notes/theme.svelte.ts), so the two can't disagree.
 */
import type { ThemeOptions } from '@parasolui/ui/theme'

/** What a visitor who has never picked a theme sees. */
export const SITE_THEME_DEFAULT = 'warmStudioDark'

export const SITE_THEME = {
	key: 'parasolui-site:theme',
	fallback: SITE_THEME_DEFAULT,
	/** The page's own colors (vite.config.ts, page.css) and Tailwind's `dark:` follow `.dark`. */
	darkClass: true,
	/** Only a pick is saved, so a visitor who never picked one gets a later default too. */
	store: 'changes',
} satisfies ThemeOptions
