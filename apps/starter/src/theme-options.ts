/**
 * The theme's options, read by both the Vite plugin (vite.config.ts, which writes the boot script that puts the saved
 * theme on the page before it paints) and createTheme (App.svelte). One object, so the two can't disagree: a different
 * `key` in each would boot one theme and then switch to another, a flash on every reload.
 */
export const THEME = {
	/** Where the choice is saved (localStorage). Give each app its own. */
	key: 'parasol-starter:theme',
	/** Also put `.dark` on <html> for a dark theme, so Tailwind's `dark:` classes follow it. */
	darkClass: true,
}
