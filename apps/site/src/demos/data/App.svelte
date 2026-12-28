<!--
  The Database demo: a small Parasol Bench of two databases. Artworks: the bench's first 100
  artworks from the Art Institute of Chicago's public-domain collection (artworks.json, made by
  make-data.mjs), the rows the Data views section starts on, with the bench's own pictures where its
  data is served, in four saved views. Artists: the people who made them (artists.json), in two.
  Each database's views are kept in this browser (persistedViews): views added from the tabs' +,
  renamed, deleted or changed come back on a reload, with the database and view that were open.
  Settings › General › Reset views puts back the views the demo ships with. Rows, properties and
  pages are kept in this browser too (persistSource); Reset data puts back the demo's own.
  An artwork's Artist is a reference to its artists' rows, and an artist's Artworks lists the
  artworks that name them (worked out from the artworks, so a changed Artist shows on both sides).
  Each row is a page that opens in a side peek; a reference opens its row. Department, Type and
  Century are colored choices.
  The sidebar lists the two databases (the toolbar's tabs are a database's views), with Search
  over them and Settings and Theme at its foot, as every demo's. Its commands (commands.ts) are in an action registry with the
  view's own, run from the command palette (⌘K) and by their keys while focus is in the demo.
  On a phone the shell is a stack: home is the sidebar under a search field, and a view is pushed
  over it with Back in its toolbar.
-->
<script lang="ts">
	import { onDestroy, tick } from 'svelte'
	import { ViewHost, MemorySource, hueOf, persistedViews, persistSource, type MemoryRow, type PersistedViews, type PersistedSource } from '@parasolui/views'
	import { canWrap, groupBy, makeView, refKind, refResolver, setRefResolver, setWidth, setWrap, type Choice, type Field, type RefResolver, type ViewConfig } from '@parasolui/views/core'
	import artworkData from './artworks.json'
	import artistData from './artists.json'
	import { ActionRegistry, formatKey, hostPlatform, type Action } from '@parasolui/ui/actions'
	import { CommandPalette, DesktopShell, SettingRow, Sidebar, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { persisted } from '@parasolui/ui/persisted'
	import type { Hue } from '@parasolui/tokens/hues'
	import { databaseCommands, viewCommands, type Dataset } from './commands'
	import { demoKeys } from '../shared/demo-keys'
	import { paletteHue } from '../shared/palette-hues'
	import { lookRoot } from '../shared/appearance.svelte'
	import { sayUnsaved } from '../shared/save-error'
	import { DemoChrome, SIDEBAR } from '../shared/chrome.svelte'
	import DemoSettings from '../shared/DemoSettings.svelte'
	import { FoldedSections } from '../shared/folded.svelte'
	import SidebarFoot from '../shared/SidebarFoot.svelte'
	import SidebarSearch from '../shared/SidebarSearch.svelte'
	import { PERSONAL } from '../shared/workspace'
	import { dataUrl } from '../../../../bench/src/lib/bench-files'

	/** An artwork as artworks.json keeps it (make-data.mjs). */
	type Artwork = {
		name: string
		image: { w: number; h: number; src?: string; thumb?: string; srcset?: { src: string; width: number }[]; color?: string; alt?: string }
		/** The museum's name for its first artist, as text. */
		artist?: string
		/** Its artists' ids in artists.json. */
		artists: string[]
		dateDisplay?: string
		year: number
		century: string
		department: string
		type: string
		medium?: string
		place?: string
		dimensions?: string
		onView: boolean
		creditLine?: string
		about?: string
	}
	/** An artist as artists.json keeps it (make-data.mjs). */
	type Artist = {
		name: string
		description?: string
		born?: number
		died?: number
		century?: string
		nationality: string[]
		movements: string[]
		birthplace?: string
		/** Their id at the Art Institute of Chicago. */
		aic?: number
	}

	const pictures = `${import.meta.env.BASE_URL}demos/data/`
	/** Where the bench's data and pictures are (vite.config.ts), as the Data views section reads them; null on a build without it. */
	const DATA: string | null = typeof __SITE_DATA__ === 'string' ? __SITE_DATA__ : null
	const MEDIA: string | undefined = typeof __SITE_MEDIA__ === 'string' ? __SITE_MEDIA__ : undefined
	/** A picture: the bench's own (its thumbnail in a cell, its card copy on a 2× screen, the large one on a page or a big card), else the small copy beside the demo. */
	function picture(id: string, image: Artwork['image'], title: string) {
		const own = { width: image.w, height: image.h, color: image.color, title: image.alt ?? title }
		if (DATA && image.src) return dataUrl(DATA, { ...own, src: image.src, thumb: image.thumb, srcset: image.srcset }, MEDIA)
		return { ...own, src: `${pictures}${id}.webp` }
	}
	const artworkRows = artworkData.rows as unknown as { id: string; values: Artwork }[]
	const artistRows = artistData.rows as unknown as { id: string; values: Artist }[]

	/** Options for these values, in this order, each once, each in the hue its name always gets (the bench's way). */
	const optionsOf = (values: (string | undefined)[]): Choice[] => [...new Set(values.filter((v): v is string => !!v))].map((id) => ({ id, label: id, hue: hueOf(id) }))
	const byName = (a: string, b: string) => a.localeCompare(b)
	const sortedBy = <T,>(rows: { values: T }[], order: (a: T, b: T) => number) => [...rows].sort((a, b) => order(a.values, b.values)).map((r) => r.values)

	// A link is `<kind>:<row id>`: an artwork's Artist holds `artist:Q5598`, an artist's Artworks `artwork:95998`.
	const ARTWORK_FIELDS: Field[] = [
		{ id: 'name', name: 'Title', type: 'text', primary: true },
		{ id: 'image', name: 'Image', type: 'image', pageCover: true, readOnly: true },
		{ id: 'artist', name: 'Artist', type: 'ref', refKinds: ['artist'], many: true },
		{ id: 'dateDisplay', name: 'Date', type: 'text' },
		{ id: 'year', name: 'Year', type: 'number', numberFormat: 'plain' },
		{ id: 'century', name: 'Century', type: 'choice', options: optionsOf(sortedBy(artworkRows, (a, b) => a.year - b.year).map((v) => v.century)) },
		{ id: 'department', name: 'Department', type: 'choice', options: optionsOf(artworkRows.map((r) => r.values.department).sort(byName)) },
		{ id: 'type', name: 'Type', type: 'choice', options: optionsOf(artworkRows.map((r) => r.values.type).sort(byName)) },
		{ id: 'medium', name: 'Medium', type: 'text' },
		{ id: 'place', name: 'Place of origin', type: 'text' },
		{ id: 'dimensions', name: 'Dimensions', type: 'text' },
		{ id: 'onView', name: 'On view', type: 'checkbox' },
		{ id: 'creditLine', name: 'Credit line', type: 'text' },
		{ id: 'link', name: 'Art Institute of Chicago', type: 'url', readOnly: true },
	]
	const ARTIST_FIELDS: Field[] = [
		{ id: 'name', name: 'Name', type: 'text', primary: true },
		{ id: 'description', name: 'Description', type: 'text' },
		{ id: 'born', name: 'Born', type: 'number', numberFormat: 'plain' },
		{ id: 'died', name: 'Died', type: 'number', numberFormat: 'plain' },
		{ id: 'century', name: 'Century', type: 'choice', options: optionsOf(sortedBy(artistRows, (a, b) => (a.born ?? 0) - (b.born ?? 0)).map((v) => v.century)) },
		{ id: 'nationality', name: 'Nationality', type: 'multi', options: optionsOf(artistRows.flatMap((r) => r.values.nationality).sort(byName)) },
		{ id: 'movements', name: 'Movements', type: 'multi', options: optionsOf(artistRows.flatMap((r) => r.values.movements).sort(byName)) },
		{ id: 'birthplace', name: 'Birthplace', type: 'text' },
		// The other side of an artwork's Artist: worked out from the artworks (`withArtworks`), so it can't be typed here.
		{ id: 'artworks', name: 'Artworks', type: 'ref', refKinds: ['artwork'], many: true, readOnly: true },
		{ id: 'link', name: 'Art Institute of Chicago', type: 'url', readOnly: true },
	]

	const artworks = new MemorySource(
		ARTWORK_FIELDS,
		artworkRows.map(({ id, values: { image, about: _about, artists: ids, ...v } }): MemoryRow => ({
			id,
			values: {
				...v,
				artist: ids.map((a) => `artist:${a}`),
				image: picture(id, image, v.name),
				link: `https://www.artic.edu/artworks/${id}`,
			},
		})),
	)
	// An artwork's page starts with what the museum says about it, as the bench's does.
	for (const { id, values } of artworkRows) if (values.about) artworks.setBody(id, { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: values.about }] }, { type: 'paragraph' }] }, { outside: true })

	/** Where each database's rows, properties and pages are kept in this browser. */
	const DATA_KEY = 'parasolui-site:database-data'
	const toaster = createToaster()
	/** A source as the demo ships it, for Reset data. */
	const shipped = (source: MemorySource) => ({ rows: $state.snapshot(source.data) as MemoryRow[], fields: $state.snapshot(source.fields) as Field[], bodies: $state.snapshot(source.bodies) })
	const artworkSeed = shipped(artworks)
	const keptArtworks = persistSource(artworks, { key: `${DATA_KEY}:artworks`, onError: sayUnsaved(toaster) })

	/** Each artist's artworks, from the artworks' Artist: the links are kept on one side and shown on both. */
	function withArtworks(rows: MemoryRow[]): MemoryRow[] {
		const by = new Map<string, string[]>(rows.map((r): [string, string[]] => [`artist:${r.id}`, []]))
		for (const a of artworks.data) for (const link of (a.values.artist as string[] | null) ?? []) by.get(link)?.push(`artwork:${a.id}`)
		return rows.map((r) => ({ id: r.id, values: { ...r.values, artworks: by.get(`artist:${r.id}`) ?? [] } }))
	}
	const artists = new MemorySource(
		ARTIST_FIELDS,
		withArtworks(
			artistRows.map(({ id, values: { aic, ...v } }): MemoryRow => ({
				id,
				values: { ...v, ...(aic ? { link: `https://www.artic.edu/artists/${aic}` } : {}) },
			})),
		),
	)
	const artistSeed = shipped(artists)
	const keptArtists = persistSource(artists, { key: `${DATA_KEY}:artists`, onError: sayUnsaved(toaster) })
	// Saved artists keep the Artworks they had: worked out again from the artworks as they are now.
	if (keptArtists.restored) artists.put(withArtworks(artists.data))
	onDestroy(() => {
		keptArtworks.stop()
		keptArtists.stop()
	})
	/** Settings › General › Reset data: both databases back to the rows, properties and pages they ship with. */
	function resetData() {
		for (const [kept, seed] of [
			[keptArtworks, artworkSeed],
			[keptArtists, artistSeed],
		] as [PersistedSource<MemorySource>, ReturnType<typeof shipped>][]) {
			kept.source.load(structuredClone(seed.rows), structuredClone(seed.fields))
			kept.source.bodies = structuredClone(seed.bodies)
			kept.save()
		}
		artists.put(withArtworks(artists.data))
		chrome.settingsOpen = false
	}
	// The other side follows: an artwork's Artist edited (or undone), or an artwork added or deleted, redraws the artists' Artworks.
	onDestroy(
		artworks.subscribe(({ changes }) => {
			if (!changes || changes.some((c) => c.kind !== 'update' || c.fields.includes('artist'))) artists.put(withArtworks(artists.data))
		}),
	)

	/** A view showing these properties in this order, the rest hidden (the bench's `view`). */
	function view(fields: Field[], show: string[], patch: Partial<ViewConfig>): ViewConfig {
		const v = makeView(fields, patch)
		v.fields = [...show.map((id) => ({ id, hidden: false })), ...fields.filter((f) => !show.includes(f.id)).map((f) => ({ id: f.id, hidden: true }))]
		return v
	}
	function grouped(fields: Field[], by: string, show: string[], patch: Partial<ViewConfig>): ViewConfig {
		const v = view(fields, show, patch)
		groupBy(v, fields.find((f) => f.id === by) ?? null)
		if (v.kind === 'board' && v.group) v.group.hideEmpty = true
		return v
	}
	const cards = (v: ViewConfig, size: 's' | 'm' | 'l' = 'm'): ViewConfig => ((v.gallery = { ...v.gallery, cover: 'image', fit: 'cover', size }), v)
	/** A table whose text stays on one line, at these widths. */
	function table(fields: Field[], v: ViewConfig, widths: Record<string, number>): ViewConfig {
		for (const f of fields) if (canWrap(f) && !f.primary) setWrap(v, f.id, false)
		for (const [id, w] of Object.entries(widths)) setWidth(v, id, w)
		return v
	}
	const NARROW = 600
	const asc = (field: string) => [{ field, dir: 'asc' as const }]

	// Each view has its own icon (Customize view, beside its name), as a Notion database's views do.
	const A = ARTWORK_FIELDS
	/** The views each database ships with: its first visit's, and Reset views'. */
	const artworkStarters = (): ViewConfig[] => [
		// The bench's order (artworks.json's), as the Data views section starts; each value on one line, so rows stay even.
		// It stays a table beside an open row's side peek (Layout settings' Keep table).
		table(A, view(A, ['name', 'image', 'artist', 'dateDisplay', 'department', 'type', 'century', 'medium', 'place'], { id: 'table', name: 'All artworks', icon: 'lucide:brush', kind: 'table', sidePeek: { show: 'table' } }), { name: 260, image: 88, artist: 180, dateDisplay: 140, department: 220, type: 170, century: 150, medium: 220, place: 150 }),
		cards(view(A, ['name', 'image', 'artist', 'type'], { id: 'gallery', name: 'Gallery', icon: 'lucide:images', kind: 'gallery' })),
		cards(grouped(A, 'department', ['name', 'image', 'artist', 'type'], { id: 'board', name: 'By department', icon: 'lucide:landmark', kind: 'board', sorts: asc('year') }), 's'),
		cards(grouped(A, 'century', ['name', 'image', 'artist', 'dateDisplay', 'department'], { id: 'list', name: 'By century', icon: 'lucide:hourglass', kind: 'list', sorts: asc('year') })),
	]
	const R = ARTIST_FIELDS
	const artistStarters = (): ViewConfig[] => [
		table(R, view(R, ['name', 'born', 'died', 'nationality', 'movements', 'artworks', 'description'], { id: 'artists', name: 'All artists', icon: 'lucide:users', kind: 'table', sorts: asc('name'), sidePeek: { show: 'table' } }), { name: 220, born: 90, died: 90, nationality: 180, movements: 220, artworks: 260, description: 280 }),
		grouped(R, 'century', ['name', 'born', 'nationality', 'artworks'], { id: 'artists-century', name: 'By century', icon: 'lucide:hourglass', kind: 'list', sorts: asc('born') }),
	]
	/** Each database's views, kept in this browser with the one open: what's stored there that isn't a list of views gives the starters. */
	const VIEWS_KEY = 'parasolui-site:database-views'
	const artworkViews = persistedViews(`${VIEWS_KEY}:artworks`, () => ARTWORK_FIELDS, artworkStarters)
	const artistViews = persistedViews(`${VIEWS_KEY}:artists`, () => ARTIST_FIELDS, artistStarters)

	const DATASETS = [
		{ id: 'artworks', name: 'Artworks', icon: 'lucide:brush', hue: 'violet', kind: 'artwork', noun: 'Artwork', fields: ARTWORK_FIELDS, saved: artworkViews, source: artworks },
		{ id: 'artists', name: 'Artists', icon: 'lucide:users', hue: 'teal', kind: 'artist', noun: 'Artist', fields: ARTIST_FIELDS, saved: artistViews, source: artists },
	] satisfies (Omit<Dataset, 'views'> & { kind: string; noun: string; hue: Hue; saved: PersistedViews; source: MemorySource })[]
	type DatasetId = (typeof DATASETS)[number]['id']
	const datasetOf = (id: string) => DATASETS.find((d) => d.id === id) ?? DATASETS[0]

	/** The databases as the commands list them: each with its views now. */
	const datasets: Dataset[] = DATASETS.map((d) => ({
		...d,
		get views() {
			return d.saved.all
		},
	}))
	/** The open database, kept in this browser; each database's view on screen is its persistedViews' current. */
	const opened = persisted<{ dataset: string }>('parasolui-site:database-open', { dataset: 'artworks' }, (v) => DATASETS.some((d) => d.id === (v as { dataset?: unknown } | null)?.dataset))
	const dataset = $derived(datasetOf(opened.current.dataset).id as DatasetId)
	const open = $derived(datasetOf(dataset))
	const shown = $derived(open.saved.view)

	// A narrow box (a phone) starts on its home with the Gallery and the artists' list picked: a table's columns don't fit there.
	let width = $state(0)
	let started = $state(false)
	$effect(() => {
		if (started || !width) return
		if (width < NARROW)
			for (const [d, id] of [[artworkViews, 'gallery'], [artistViews, 'artists-century']] as const) if (d.view.kind === 'table' && d.all.some((v) => v.id === id)) d.select(id)
		started = true
	})
	/** A phone: the shell's stack, home the sidebar. */
	const phone = $derived(width > 0 && width < NARROW)
	let pushed = $state(false)
	let narrow = $state(false)
	/** Shows a database, on one of its views (the one it showed last when left out). */
	async function go(to: string, viewId?: string) {
		const d = datasetOf(to)
		opened.current.dataset = d.id
		if (viewId) d.saved.select(viewId)
		if (narrow) pushed = true
		await tick()
		host?.focus()
	}
	/** Settings › General › Reset views: every database back to the views it ships with, on its first. */
	function resetViews() {
		for (const d of DATASETS) d.saved.reset()
		chrome.settingsOpen = false
	}

	let host = $state<ReturnType<typeof ViewHost>>()
	let palette = $state(false)
	let paletteAt = $state<string | null>(null)
	/** Opens a row of a database: in the view on screen, or in the database's table when a filter hides it. */
	async function openRow(to: string, id: string) {
		const d = datasetOf(to)
		if (dataset !== d.id) {
			opened.current.dataset = d.id
			await tick()
		}
		if (host && host.model().position(id) < 0) {
			d.saved.select(d.saved.all.find((v) => v.kind === 'table')?.id ?? d.saved.all[0].id)
			await tick()
		}
		if (narrow) pushed = true
		await tick()
		host?.model().open(id)
	}

	// Links name their artwork or artist in every view, open its row on a click, and show a card while pointed at.
	const kindOf = (kind: string) => DATASETS.find((d) => d.kind === kind)
	const rowOf = (id: string) => id.slice(id.indexOf(':') + 1)
	const nameIn = (source: MemorySource, row: string) => {
		const v = source.rows.includes(row) ? source.cell(row, 'name').value : null
		return v == null ? null : String(v)
	}
	const text = (source: MemorySource, row: string, field: string) => {
		const v = source.cell(row, field).value
		return v == null || v === '' ? '' : Array.isArray(v) ? v.join(', ') : String(v)
	}
	const before = refResolver()
	const links: RefResolver = {
		resolve(id) {
			const d = kindOf(refKind(id))
			if (!d) return before?.resolve(id) ?? null
			const name = nameIn(d.source, rowOf(id))
			return name == null ? null : { name, kind: d.kind }
		},
		open(id) {
			const d = kindOf(refKind(id))
			if (d) void openRow(d.id, rowOf(id))
			else before?.open?.(id)
		},
		search(query, kinds) {
			const q = query.trim().toLowerCase()
			return DATASETS.filter((d) => !kinds?.length || kinds.includes(d.kind)).flatMap((d) =>
				d.source.rows.map((row) => ({ id: `${d.kind}:${row}`, name: nameIn(d.source, row) ?? '', kind: d.kind })).filter((hit) => hit.name.toLowerCase().includes(q)),
			)
		},
		groupList: (kinds) => DATASETS.filter((d) => kinds?.includes(d.kind)).flatMap((d) => d.source.rows.map((row) => `${d.kind}:${row}`)),
		kindInfo: (kind) => {
			const d = kindOf(kind)
			return d ? { label: d.noun, icon: d.icon } : null
		},
		peek(id) {
			const d = kindOf(refKind(id))
			const row = rowOf(id)
			if (!d || !d.source.rows.includes(row)) return null
			if (d.id === 'artists') {
				const life = [text(artists, row, 'born'), text(artists, row, 'died')].filter(Boolean).join('–')
				return {
					kind: 'Artist',
					lines: [
						{ name: 'Lived', value: life },
						{ name: 'Nationality', value: text(artists, row, 'nationality') },
						{ name: 'Artworks', value: String((artists.cell(row, 'artworks').value as string[] | null)?.length ?? 0) },
					].filter((l) => l.value),
					text: text(artists, row, 'description'),
				}
			}
			return {
				kind: `Artwork · ${text(artworks, row, 'type')}`,
				lines: [
					{ name: 'Date', value: text(artworks, row, 'dateDisplay') },
					{ name: 'Department', value: text(artworks, row, 'department') },
					{ name: 'Medium', value: text(artworks, row, 'medium') },
				].filter((l) => l.value),
			}
		},
	}
	setRefResolver(links)
	// Put back what was there, unless a demo mounted since has set its own.
	onDestroy(() => refResolver() === links && setRefResolver(before))

	const actions = new ActionRegistry()
	/** Settings and the Theme menu, as every demo's sidebar foot opens them. General has Reset views. */
	const chrome = new DemoChrome([{ id: 'general', label: 'General', icon: 'lucide:settings', keywords: ['Reset views', 'Reset data', 'Restore views', 'Start over'] }])
	const artistNames = (ids: string[]) => ids.map((a) => nameIn(artists, a)).filter((n): n is string => !!n)
	actions.register(
		{ id: 'app.palette', label: 'Search commands', group: 'App', keys: ['Mod+K'], inFields: true, hidden: true, run: () => (palette = true) },
		...databaseCommands({
			datasets,
			dataset: () => dataset,
			shown: () => shown,
			go: (to, v) => void go(to, v),
			rows: (to) =>
				to === 'artists'
					? artistRows.map((r) => ({ id: r.id, title: r.values.name, hint: r.values.description, aliases: r.values.nationality }))
					: artworkRows.map((r) => ({ id: r.id, title: r.values.name, hint: artistNames(r.values.artists).join(', ') || r.values.artist, aliases: [...artistNames(r.values.artists), r.values.type] })),
			open: (to, id) => void openRow(to, id),
			openPalette: (at) => (paletteAt = at),
			addRow: () => host?.addRow(),
		}),
		{ id: 'data.resetViews', label: 'Reset views', group: 'Views', icon: 'lucide:rotate-ccw', aliases: ['restore views', 'start over'], run: resetViews },
		{ id: 'data.resetData', label: 'Reset data', group: 'Views', icon: 'lucide:rotate-ccw', aliases: ['restore data', 'start over'], run: resetData },
		...chrome.actions(() => (paletteAt = 'theme.set')),
	)
	// Go to each saved view, made again whenever a database's views change (added, renamed, deleted).
	$effect(() => {
		const own = viewCommands({ datasets, shown: () => shown, go: (to, v) => void go(to, v) })
		actions.register(...own)
		return () => actions.unregister(...own)
	})
	// The view's own commands, for whichever host is on screen (one per database).
	$effect(() => {
		if (!host) return
		const own: Action[] = host.actions()
		actions.register(...own)
		return () => actions.unregister(...own)
	})
	// Its keys only while focus is in the demo (or the last click was): it sits on a page.
	let root = $state<HTMLElement>()
	$effect(() => (root ? demoKeys(root, (e) => actions.handleKey(e)) : undefined))
	const paletteKeys = formatKey('Mod+K', hostPlatform() === 'mac')
	const search = () => (palette = true)
	const sections = new FoldedSections('database')
</script>

<!-- The sidebar: the databases. A database's views are the toolbar's tabs. On a phone it is the stack's home. -->
{#snippet nav()}
	{#if !phone}
		<SidebarSection><SidebarSearch onsearch={search} text="Search commands, artworks and artists" testid="data" /></SidebarSection>
	{/if}
	<SidebarSection label="Databases" bind:open={() => sections.open('databases'), (v) => sections.set('databases', v)}>
		{#each DATASETS as d (d.id)}
			<SidebarItem icon={{ type: 'icon', name: d.icon, color: d.hue }} label={d.name} count={d.source.rows.length} active={dataset === d.id} onclick={() => go(d.id)} data-testid="data-dataset-{d.id}" />
		{/each}
	</SidebarSection>
{/snippet}

{#snippet foot()}
	<SidebarFoot {chrome} {phone} testid="data" workspace={PERSONAL} />
{/snippet}

<!-- A shell with a sidebar (on a phone, the stack's home): the desktop density, a tooltip host and popups kept inside the frame. -->
<div class="parasol-desktop relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" data-parasol-density="desktop" bind:clientWidth={width} bind:this={root} {@attach lookRoot} data-demo-data>
	<DesktopShell fill="parent" embedded stack={NARROW} bind:pushed bind:narrow onsearch={search} searchLabel="Search artworks and artists" searchKeys={paletteKeys}>
		{#snippet sidebar()}
			{#if width}
				<Sidebar title={narrow ? 'Database' : undefined} toggleAt="start" label="Databases" width={SIDEBAR} footer={foot}>{@render nav()}</Sidebar>
			{/if}
		{/snippet}
		{#snippet overlay()}
			<Toaster {toaster} undoKey hotkeysWithin={root} />
			<DemoSettings {chrome} {phone}>
				{#snippet page(p)}
					{#if p.id === 'general'}
						<SettingRow label="Reset views" description="Puts back the views each database ships with. Views you added, renamed or changed are lost.">
							<Button size="sm" variant="secondary" onclick={resetViews} data-testid="data-reset-views">Reset</Button>
						</SettingRow>
						<SettingRow label="Reset data" description="Puts back the rows, properties and pages each database ships with. Your edits are lost.">
							<Button size="sm" variant="secondary" onclick={resetData} data-testid="data-reset-data">Reset</Button>
						</SettingRow>
					{/if}
				{/snippet}
			</DemoSettings>
		{/snippet}
		{#if started}
			{#key dataset}
				<ViewHost bind:this={host} source={open.source} view={shown} views={open.saved} history="none" exportCSV strayKeys={false} paneId="" tabs={!narrow} {toaster} />
			{/key}
		{/if}
	</DesktopShell>
	<CommandPalette bind:open={palette} bind:at={paletteAt} {actions} placeholder="Search commands, artworks and artists" hues={paletteHue} container="parent" screen={narrow || undefined} />
</div>
