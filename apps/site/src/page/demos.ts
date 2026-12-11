/**
 * The demos the landing page offers, in order: the window's tabs, the cards under it and the
 * footer's Demos links are all made from this list at build time (vite.config.ts). A demo shows
 * once it isn't marked `soon` and its folder has an `App.svelte` (src/demos/<id>/); the hero's own
 * list (src/demos/registry.ts) needs it too. Its card shows its thumbnails once scripts/stills.mjs
 * has taken them.
 */
export type PageDemo = {
	id: string
	name: string
	/** The card's line under the name. */
	line: string
	/** The tab's icon: a Lucide icon's SVG paths. */
	icon: string
	/** Still being built: left off the page. */
	soon?: boolean
}

export const PAGE_DEMOS: PageDemo[] = [
	{
		id: 'data',
		name: 'Database',
		line: 'Tables, boards and galleries of 95 artworks',
		icon: '<path d="M12 3v18" /><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M3 9h18M3 15h18" />',
	},
	{
		id: 'notes',
		name: 'Notes',
		line: 'A notes app on the block editor',
		icon: '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4M2 6h4M2 10h4M2 14h4M2 18h4" /><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />',
	},
	{
		id: 'helpdesk',
		name: 'Help desk',
		line: 'A support inbox with a command bar',
		icon: '<path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />',
	},
	{
		id: 'chat',
		name: 'Chat',
		// Placeholder: the demo's own line once it's in.
		line: 'An AI chat with streamed replies',
		icon: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />',
		soon: true,
	},
]
