/**
 * The header's glyphs as plain SVG, so the header draws in full from its prerendered HTML: no icon
 * set to fetch, nothing that waits for a script. Lucide's (ISC) on a 24 box, stroked; GitHub's
 * mark on a 16 box, filled.
 */
export type SiteIconName = 'theme' | 'search' | 'menu' | 'close' | 'chevron' | 'github' | 'external' | 'user' | 'bot' | 'check'

export type SiteIcon = { box: number; fill: boolean; body: string }

export const SITE_ICONS: Record<SiteIconName, SiteIcon> = {
	theme: {
		box: 24,
		fill: false,
		body: '<path d="M12 22a1 1 0 0 1 0-20a10 9 0 0 1 10 9a5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>',
	},
	search: { box: 24, fill: false, body: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>' },
	menu: { box: 24, fill: false, body: '<path d="M4 7h16M4 12h16M4 17h16"/>' },
	close: { box: 24, fill: false, body: '<path d="M18 6 6 18M6 6l12 12"/>' },
	chevron: { box: 24, fill: false, body: '<path d="m9 18 6-6-6-6"/>' },
	user: { box: 24, fill: false, body: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>' },
	bot: { box: 24, fill: false, body: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/>' },
	external: { box: 24, fill: false, body: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>' },
	check: { box: 24, fill: false, body: '<path d="M20 6 9 17l-5-5"/>' },
	github: {
		box: 16,
		fill: true,
		body: '<path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/>',
	},
}
