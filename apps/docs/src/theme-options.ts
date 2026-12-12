/**
 * The theme's options, read by the Vite plugin's boot script and by createTheme, so a reload keeps
 * the theme with no flash. The key is the landing page's (apps/site), so the whole site, served on
 * one origin, shares one theme.
 */
export const THEME = {
	key: 'parasolui-site:theme',
	darkClass: true,
}
