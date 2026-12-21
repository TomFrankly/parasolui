/** A place the header links to: the site's (Demo, Docs) or, in the phone menu, a section of the page. */
export type SiteLink = {
	label: string
	href: string
	/** The page you're on is this place (the Docs link, in the docs): `aria-current="page"`. */
	current?: boolean
	/** Opens in a new tab, with the new-tab glyph after its name: a place that's an app of its own (the demo) or another site. */
	newTab?: boolean
}
