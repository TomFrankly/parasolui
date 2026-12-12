/**
 * The marketing site's commands: what its command bar (CommandBar.svelte, ⌘K anywhere on the page)
 * lists, on the kit's ActionRegistry. Each is one entry in `siteActions` below; to add one, add an
 * `Action` there (an id, a label, a group, a lucide icon and a `run`, or a `page` of rows for a
 * command that opens a list, as Open demo… does).
 *
 * Search docs is a search page on the docs' own index (docs-search.ts): its rows are the docs'
 * pages, a search finds pages and their headings, and the bar's `searchIn` names it, so a search
 * among the commands ends with "Search docs for “…”".
 */
import { ActionRegistry, type Action, type Item } from '@parasolui/ui/actions'
import { themeAction } from '@parasolui/ui/theme'
import { theme } from '../demos/notes/theme.svelte'
import { EXPANDABLE, expand, type ExpandId } from './expand'
import { loadIndex, pageItems, searchDocs, type SearchPage } from './docs-search'

/** Each demo's icon in the Open demo… page. */
const DEMO_ICONS: Partial<Record<ExpandId, string>> = {
	hero: 'lucide:app-window',
	'data-views': 'lucide:table',
	editor: 'lucide:file-text',
	shell: 'lucide:panels-top-left',
}

/**
 * A link the page's header has, read from it at run time: the addresses are filled into the HTML
 * at build time (site.config.mjs), so the header is where they are. Null when the header has no
 * such link, or it was never filled in.
 */
function headerLink(selector: string): string | null {
	const href = document.querySelector<HTMLAnchorElement>(`.lp-nav ${selector}`)?.href
	return href && !href.includes('%') ? href : null
}
/** The header's Docs link: the nav link whose text is Docs. */
function docsLink(): string | null {
	const link = [...document.querySelectorAll<HTMLAnchorElement>('.lp-nav a.parasol-site-link')].find((a) => a.textContent?.trim() === 'Docs')
	return link && !link.href.includes('%') ? link.href : null
}

// link-ok: only the header's own links, filled in at build time from site.config.mjs.
const go = (href: string) => () => window.open(href, '_blank', 'noopener')

export type SiteHost = {
	/** Opens the command bar straight on a page (an action's id). */
	openAt: (id: string) => void
}

export function siteActions(host: SiteHost): ActionRegistry {
	const repo = headerLink('a[aria-label$=" on GitHub"]')
	const docs = docsLink()
	const demos: Action = {
		id: 'site.demos',
		label: 'Open demo…',
		group: 'Go',
		icon: 'lucide:maximize-2',
		hue: 'green',
		aliases: ['demos', 'examples', 'full screen', 'try'],
		page: (): Item[] => EXPANDABLE.map((d) => ({ id: d.id, label: d.label, icon: DEMO_ICONS[d.id] ?? 'lucide:maximize-2', hue: 'green', run: () => void expand(d.id) })),
		run: () => host.openAt('site.demos'),
	}
	const actions: Action[] = [
		{
			id: 'site.home',
			label: 'Home',
			group: 'Go',
			icon: 'lucide:house',
			hue: 'blue',
			aliases: ['top', 'start', 'scroll to top'],
			run: () => {
				const root = new URL('./', document.baseURI)
				// Another page of the site goes to its home; on the home page, back to the top.
				// link-ok: the site's own root, from the page's base address.
				if (location.pathname !== root.pathname) return void location.assign(root.href)
				window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
			},
		},
		demos,
		{ ...themeAction(theme, () => host.openAt('theme.set'), { group: 'View' }), hue: 'violet' },
	]
	if (docs) {
		const base = docs.endsWith('/') ? docs : `${docs}/`
		// link-ok: only the docs' own page addresses, from their search.json.
		const open = (href: string): void => void location.assign(new URL(href, base).href)
		const index = (): Promise<SearchPage[]> => loadIndex(base).catch(() => [] as SearchPage[])
		actions.push({
			id: 'docs.search',
			label: 'Search docs',
			group: 'Go',
			icon: 'lucide:search',
			hue: 'amber',
			aliases: ['find', 'pages', 'documentation', 'help'],
			prepare: () => void index(),
			page: async () => pageItems(await index(), open),
			search: async (q) => searchDocs(await index(), q, open),
			pageSearched: false,
			run: () => host.openAt('docs.search'),
		})
	}
	if (docs) actions.push({ id: 'site.docs', label: 'Open docs', group: 'Links', icon: 'lucide:book-open', hue: 'amber', aliases: ['docs', 'documentation', 'help', 'guide'], run: go(docs) })
	if (repo) actions.push({ id: 'site.repo', label: 'Open GitHub repo', group: 'Links', icon: 'lucide:github', hue: 'gray', aliases: ['github', 'source', 'code', 'repository'], run: go(repo) })
	return new ActionRegistry().register(...actions)
}
