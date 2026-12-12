/** A place the header links to: the site's (Demo, Docs) or, in the phone menu, a section of the page. */
export type SiteLink = {
	label: string
	href: string
	/** The page you're on is this place (the Docs link, in the docs): `aria-current="page"`. */
	current?: boolean
}
