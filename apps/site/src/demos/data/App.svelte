<!--
  The Database demo: a small Parasol Bench. The bench's first 100 artworks from the Art Institute of
  Chicago's public-domain collection (artworks.json, made by make-data.mjs), the rows the Data views
  section starts on, with the bench's own pictures where its data is served; in its four saved views,
  each row a page that opens in a side peek. Department, Type and Century are colored choices.
  Its commands (commands.ts) are in an action registry with the view's own, run from the command
  palette (⌘K, or the button at the toolbar's end) and by their keys while focus is in the demo.
  On a phone the shell is a stack: home lists the saved views under a search field, and a view is
  pushed over it with Back in its toolbar.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import { ViewHost, MemorySource, hueOf, type MemoryRow, type SavedViews } from '@parasolui/views'
	import { canWrap, groupBy, makeView, setWidth, setWrap, type Choice, type Field, type ViewConfig } from '@parasolui/views/core'
	import data from './artworks.json'
	import { ActionRegistry, formatKey, hostPlatform } from '@parasolui/ui/actions'
	import { Button } from '@parasolui/ui/button'
	import { CommandPalette, DesktopShell, Sidebar, SidebarItem, SidebarSection, shellTooltip } from '@parasolui/ui/desktop'
	import type { IconName } from '@parasolui/ui/icon'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { databaseCommands, KIND_ICON } from './commands'
	import { demoKeys } from '../shared/demo-keys'
	import { paletteHue } from '../shared/palette-hues'
	import { dataUrl } from '../../../../bench/src/lib/bench-files'

	/** An artwork as artworks.json keeps it (make-data.mjs). */
	type Artwork = {
		name: string
		image: { w: number; h: number; src?: string; thumb?: string; srcset?: { src: string; width: number }[]; color?: string; alt?: string }
		artist?: string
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
	const rows = data.rows as unknown as { id: string; values: Artwork }[]

	/** Every value a field's rows hold, in `order`, each in the hue its name always gets (the bench's way). */
	function options(field: keyof Artwork, order: (a: Artwork, b: Artwork) => number = (a, b) => String(a[field]).localeCompare(String(b[field]))): Choice[] {
		const seen = new Map<string, Artwork>()
		for (const { values } of [...rows].sort((a, b) => order(a.values, b.values))) {
			const v = values[field]
			if (typeof v === 'string' && !seen.has(v)) seen.set(v, values)
		}
		return [...seen.keys()].map((id) => ({ id, label: id, hue: hueOf(id) }))
	}

	const FIELDS: Field[] = [
		{ id: 'name', name: 'Title', type: 'text', primary: true },
		{ id: 'image', name: 'Image', type: 'image', pageCover: true, readOnly: true },
		{ id: 'artist', name: 'Artist', type: 'text' },
		{ id: 'dateDisplay', name: 'Date', type: 'text' },
		{ id: 'year', name: 'Year', type: 'number', numberFormat: 'plain' },
		{ id: 'century', name: 'Century', type: 'choice', options: options('century', (a, b) => a.year - b.year) },
		{ id: 'department', name: 'Department', type: 'choice', options: options('department') },
		{ id: 'type', name: 'Type', type: 'choice', options: options('type') },
		{ id: 'medium', name: 'Medium', type: 'text' },
		{ id: 'place', name: 'Place of origin', type: 'text' },
		{ id: 'dimensions', name: 'Dimensions', type: 'text' },
		{ id: 'onView', name: 'On view', type: 'checkbox' },
		{ id: 'creditLine', name: 'Credit line', type: 'text' },
		{ id: 'link', name: 'Art Institute of Chicago', type: 'url', readOnly: true },
	]

	const source = new MemorySource(
		FIELDS,
		rows.map(({ id, values: { image, about: _about, ...v } }): MemoryRow => ({
			id,
			values: {
				...v,
				image: picture(id, image, v.name),
				link: `https://www.artic.edu/artworks/${id}`,
			},
		})),
	)
	// An artwork's page starts with what the museum says about it, as the bench's does.
	for (const { id, values } of rows) if (values.about) source.setBody(id, { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: values.about }] }, { type: 'paragraph' }] })

	/** A view showing these properties in this order, the rest hidden (the bench's `view`). */
	function view(show: string[], patch: Partial<ViewConfig>): ViewConfig {
		const v = makeView(FIELDS, patch)
		v.fields = [...show.map((id) => ({ id, hidden: false })), ...FIELDS.filter((f) => !show.includes(f.id)).map((f) => ({ id: f.id, hidden: true }))]
		return v
	}
	function grouped(by: string, show: string[], patch: Partial<ViewConfig>): ViewConfig {
		const v = view(show, patch)
		groupBy(v, FIELDS.find((f) => f.id === by) ?? null)
		if (v.kind === 'board' && v.group) v.group.hideEmpty = true
		return v
	}
	const cards = (v: ViewConfig, size: 's' | 'm' | 'l' = 'm'): ViewConfig => ((v.gallery = { ...v.gallery, cover: 'image', fit: 'cover', size }), v)
	/** A table whose text stays on one line, at these widths. */
	function table(v: ViewConfig, widths: Record<string, number>): ViewConfig {
		for (const f of FIELDS) if (canWrap(f) && !f.primary) setWrap(v, f.id, false)
		for (const [id, w] of Object.entries(widths)) setWidth(v, id, w)
		return v
	}
	const NARROW = 600
	const byYear = [{ field: 'year', dir: 'asc' as const }]

	// Each view has its own icon (View settings, beside its name), as a Notion database's views do.
	const all = $state<ViewConfig[]>([
		// The bench's order (artworks.json's), as the Data views section starts; each value on one line, so rows stay even.
		// It stays a table beside an open row's side peek (Layout settings' Keep table).
		table(view(['name', 'image', 'artist', 'dateDisplay', 'department', 'type', 'century', 'medium', 'place'], { id: 'table', name: 'All artworks', icon: 'lucide:frame', kind: 'table', sidePeek: { show: 'table' } }), { name: 260, image: 88, artist: 180, dateDisplay: 140, department: 220, type: 170, century: 150, medium: 220, place: 150 }),
		cards(view(['name', 'image', 'artist', 'type'], { id: 'gallery', name: 'Gallery', icon: 'lucide:images', kind: 'gallery' })),
		cards(grouped('department', ['name', 'image', 'artist', 'type'], { id: 'board', name: 'By department', icon: 'lucide:landmark', kind: 'board', sorts: byYear }), 's'),
		cards(grouped('century', ['name', 'image', 'artist', 'dateDisplay', 'department'], { id: 'list', name: 'By century', icon: 'lucide:hourglass', kind: 'list', sorts: byYear })),
	])
	let current = $state('table')
	// A narrow box (a phone) starts on its home, the saved views, with the Gallery picked: a table's columns don't fit there.
	let width = $state(0)
	let started = $state(false)
	$effect(() => {
		if (started || !width) return
		if (width < NARROW) current = 'gallery'
		started = true
	})
	/** A phone: the shell's stack, home the saved views. */
	const phone = $derived(width > 0 && width < NARROW)
	let pushed = $state(false)
	let narrow = $state(false)
	function go(id: string) {
		current = id
		if (narrow) pushed = true
	}
	const views: SavedViews = { all, select: (id) => (current = id) }
	const shown = $derived(all.find((v) => v.id === current) ?? all[0])

	let host = $state<ReturnType<typeof ViewHost>>()
	let palette = $state(false)
	let paletteAt = $state<string | null>(null)
	/** Opens an artwork: in the view on screen, or in All artworks when a filter hides it. */
	async function open(id: string) {
		if (host && host.model().position(id) < 0) current = 'table'
		if (narrow) pushed = true
		await tick()
		host?.model().open(id)
	}
	const actions = new ActionRegistry()
	let registered = false
	$effect(() => {
		if (!host || registered) return
		registered = true
		const h = host
		actions.register(
			{ id: 'app.palette', label: 'Search commands', group: 'App', keys: ['Mod+K'], inFields: true, hidden: true, run: () => (palette = true) },
			...databaseCommands({ fields: FIELDS, all, shown: () => shown, go: (id) => (go(id), h.focus()), host: h, rows: () => rows.map((r) => ({ id: r.id, title: r.values.name, artist: r.values.artist, type: r.values.type })), open, openPalette: (at) => (paletteAt = at) }),
			...h.actions(),
		)
	})
	// Its keys only while focus is in the demo (or the last click was): it sits on a page.
	let root = $state<HTMLElement>()
	$effect(() => (root ? demoKeys(root, (e) => actions.handleKey(e)) : undefined))
	const paletteKeys = formatKey('Mod+K', hostPlatform() === 'mac')
</script>

<!-- A shell with no sidebar (on a phone, the saved views as the stack's home): the desktop density, a tooltip host and popups kept inside the frame.
     It paints no background of its own: the frame already does, and a second layer shifts its rounded corners. -->
<div class="parasol-desktop relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" data-parasol-density="desktop" bind:clientWidth={width} bind:this={root} data-demo-data>
	<DesktopShell fill="parent" embedded style="background: none" stack={NARROW} bind:pushed bind:narrow onsearch={() => (palette = true)} searchLabel="Search artworks" searchKeys={paletteKeys}>
		{#snippet sidebar()}
			{#if phone}
				<Sidebar title="Database" label="Views">
					<SidebarSection>
						{#each all as v (v.id)}
							<SidebarItem icon={(KIND_ICON[v.kind] ?? 'lucide:table') as IconName} label={v.name} active={current === v.id} onclick={() => go(v.id)} />
						{/each}
					</SidebarSection>
				</Sidebar>
			{/if}
		{/snippet}
		{#if started}
			<ViewHost bind:this={host} {source} view={shown} {views} history="none" exportCSV strayKeys={false} paneId="" tabs={!narrow}>
				{#snippet end()}
					{#if !narrow}<Button variant="ghost" size="icon-sm" aria-label="Search commands" onclick={() => (palette = true)} data-testid="palette-button" {@attach shellTooltip({ text: 'Search commands', keys: paletteKeys })}>
						<ParasolIcon name="lucide:command" />
					</Button>{/if}
				{/snippet}
			</ViewHost>
		{/if}
	</DesktopShell>
	<CommandPalette bind:open={palette} bind:at={paletteAt} {actions} placeholder="Search commands and artworks" hues={paletteHue} container="parent" screen={narrow} />
</div>
