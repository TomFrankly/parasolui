<!--
  The views at size, for timing (`#/perf?rows=1000&kind=table`, `add=0` for a source that can't add rows, `wrap=1` or `wrap=half` for names that wrap, `sort=-seen` sorted): one ViewHost over a made-up source
  shaped like a museum's catalog (a name, a number, two choice fields, six measures, a date, a box).
  tests/perf.spec.ts drops rows here and holds each interaction to a budget.
  `part=listpane` or `part=datatable` draws the kit's ListPane or DataTable over the same rows instead, for the count budgets
  (tests/counts.spec.ts). `part=kit` is a small app around the same rows: a DockPane holding a SegmentedControl over
  a ListPane, and a row of buttons the focus ring glides along (installFocusGlide); `part=palette` an open CommandPalette
  listing every row. The page around them grows with `rows`, so their budgets catch work that grows with it.
  `part=two&dir=row|col` draws two list views side by side or stacked, each over its own rows (a1…, b1…), for the
  keys pressed with focus nowhere, which go to the first in reading order (tests/views-keyboard.spec.ts).
  `part=mount&what=tag|button|checkbox|icon|badge` draws nothing until `__perf.mount(true)`, then `rows` of that kit part at
  once (a Button with a shellTooltip), and `__perf.mount(false)` takes them away: what a screenful of a part costs to mount
  and unmount (tests/perf/kit-mount.mjs).
  `part=menu` is a menu button over a ListPane of every row, for what opening a menu costs. `part=embedded` is a page that
  scrolls with a DesktopShell in it holding a ListPane and a SourceBrowser, `embedded` unless `embedded=0`
  (tests/view-wheel.spec.ts).
  `part=editor` opens the page editor on a page of `rows` blocks of every kind (benchDoc), loaded only for it.
  `__perf.addRow()` is the app's own New (ViewHost's `addRow`), for the new row's reveal in every layout
  (tests/layouts.spec.ts).
-->
<script lang="ts">
	import { flushSync } from 'svelte'
	import { Button } from '@parasolui/ui/button'
	import { Badge } from '@parasolui/ui/badge'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { lucideIcons } from '@parasolui/ui/icon-value'
	import { SourceBrowser } from '@parasolui/ui/source-browser'
	import { Checkbox } from '@parasolui/ui/checkbox'
	import { Tag } from '@parasolui/ui/tag'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { shellTooltip, CommandPalette, DataTable, DesktopShell, DockPane, EmptyState, ListPane, ListRow, SegmentedControl, type TableColumn, type TableSort } from '@parasolui/ui/desktop'
	import { ActionRegistry, type Item } from '@parasolui/ui/actions'
	import { installFocusGlide } from '@parasolui/ui/a11y'
	import { MemorySource, ViewHost, type MemoryRow } from '@parasolui/views'
	import { makeView, type Field, type ViewKind } from '@parasolui/views/core'
	import type { Hue } from '@parasolui/tokens/hues'

	const q = new URLSearchParams(location.hash.split('?')[1] ?? '')
	const n = Number(q.get('rows') ?? 1000)
	const kind = (q.get('kind') ?? 'table') as ViewKind
	const part = q.get('part')
	// `time=1`: Seen holds ISO timestamps rather than days; `empty=1`: the app's own empty state (ViewHost `empty`).
	const time = q.get('time') === '1'
	// `wrap=1`: names wrap onto one, two or three lines, so rows are of mixed heights; `wrap=half`: only the second half's, unlike the first rows drawn.
	const wrapFrom = q.get('wrap') === '1' ? 0 : q.get('wrap') === 'half' ? n / 2 : Infinity
	const withEmpty = q.get('empty') === '1'
	// `long=1`: every third name is long enough to take a few lines in a wrapped column.
	const long = q.get('long') === '1'
	// `sort=seen` or `sort=-seen`: the view sorted by that field, up or down.
	const sortBy = q.get('sort')

	const TYPES = ['wood', 'clay', 'glass', 'wool', 'paper', 'silk', 'gold', 'bronze', 'ivory', 'oil', 'ink', 'marble', 'silver', 'porcelain', 'tempera', 'iron', 'steel', 'watercolor']
	const HUES: Hue[] = ['green', 'orange', 'blue', 'lime', 'gray', 'violet', 'yellow', 'brown', 'pink', 'red', 'purple', 'slate', 'indigo', 'cyan', 'teal', 'gray', 'slate', 'sky']
	const STATS = ['Height', 'Width', 'Depth', 'Weight', 'Views', 'Loans']
	const fields: Field[] = [
		{ id: 'name', name: 'Name', type: 'text', primary: true },
		{ id: 'no', name: 'No.', type: 'number' },
		{ id: 'type', name: 'Medium', type: 'multi', options: TYPES.map((t, i) => ({ id: t, label: t[0].toUpperCase() + t.slice(1), hue: HUES[i] })) },
		{ id: 'gen', name: 'Century', type: 'choice', options: [1, 2, 3, 4, 5].map((g) => ({ id: `g${g}`, label: `${13 + g}00s` })) },
		...STATS.map((s, i): Field => ({ id: `s${i}`, name: s, type: 'number' })),
		{ id: 'seen', name: 'Seen', type: 'date' },
		{ id: 'favorite', name: 'Favorite', type: 'checkbox' },
	]
	// A fixed walk, so every run has the same rows.
	let seed = 7
	const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
	const rows: MemoryRow[] = Array.from({ length: n }, (_, i) => ({
		id: `p${i + 1}`,
		values: {
			name: i >= wrapFrom ? `Work ${i + 1}${' with a longer title that wraps'.repeat((i % 3) * 2)}` : long && i % 3 === 0 ? `Work ${i + 1}, ${'with a title long enough to take a few lines '.repeat(2)}` : `Work ${i + 1}`,
			no: i + 1,
			type: [TYPES[rnd(18)], ...(rnd(2) ? [TYPES[rnd(18)]] : [])].filter((t, j, a) => a.indexOf(t) === j),
			gen: `g${1 + Math.floor((i * 5) / n)}`,
			...Object.fromEntries(STATS.map((_, j) => [`s${j}`, 20 + rnd(130)])),
			seen: `2026-${String(1 + rnd(12)).padStart(2, '0')}-${String(1 + rnd(28)).padStart(2, '0')}${time ? `T${String(rnd(24)).padStart(2, '0')}:27:01Z` : ''}`,
			favorite: rnd(3) === 0,
		},
	}))
	const source = new MemorySource(fields, rows)
	// part=two: two views, each over a few rows of its own.
	const dir = q.get('dir') === 'col' ? 'col' : 'row'
	const twin = (k: string) => new MemorySource(fields, rows.slice(0, 4).map((r, i) => ({ id: `${k}${i + 1}`, values: { ...r.values, name: `${k.toUpperCase()} ${i + 1}` } })))
	const twins = part === 'two' ? (['a', 'b'] as const).map((k) => ({ k, source: twin(k), view: makeView(fields, { name: k, kind: 'list' }) })) : []
	// `add=0`: rows written by code, which the views don't offer to add (Abilities.addRow).
	if (q.get('add') === '0') source.can = { ...source.can, addRow: false }
	// `peek=list`: a table shows as a list beside its side peek (ViewConfig.sidePeek).
	const view = $state(makeView(fields, { name: 'All', kind, ...(q.get('peek') === 'list' ? { sidePeek: { show: 'list' as const } } : {}), sorts: sortBy ? [{ field: sortBy.replace(/^-/, ''), dir: sortBy.startsWith('-') ? 'desc' : 'asc' }] : [] }))
	// part=mount: one kit part, `rows` times, drawn and taken away on demand.
	const what = q.get('what') ?? 'tag'
	let mounted = $state(false)
	const mount = (on: boolean) => {
		const t = performance.now()
		mounted = on
		flushSync()
		return performance.now() - t
	}
		let host = $state<ReturnType<typeof ViewHost>>()
	;(window as unknown as { __perf: unknown }).__perf = { source, mount, addRow: () => host?.addRow() }

	// The kit's own list and table over the same rows.
	type Row = MemoryRow
	const name = (r: Row) => String(r.values.name)
	const columns: TableColumn<Row>[] = [
		{ key: 'name', label: 'Name', compare: (a, b) => name(a).localeCompare(name(b)) },
		{ key: 'no', label: 'No.', width: '5rem', align: 'end', compare: (a, b) => Number(a.values.no) - Number(b.values.no) },
		{ key: 's0', label: 'Height', width: '5rem', align: 'end', compare: (a, b) => Number(a.values.s0) - Number(b.values.s0) },
	]
	let selected = $state<string | null>(null)
	let sort = $state<TableSort>(null)

	// part=kit: a layout switcher, a docked list, and buttons the ring glides along.
	type Layout = 'list' | 'table' | 'board'
	let layout = $state<Layout>('list')
	const LAYOUTS: { value: Layout; label: string; icon: 'lucide:list' | 'lucide:table' | 'lucide:layout-grid' }[] = [
		{ value: 'list', label: 'List', icon: 'lucide:list' },
		{ value: 'table', label: 'Table', icon: 'lucide:table' },
		{ value: 'board', label: 'Board', icon: 'lucide:layout-grid' },
	]
	$effect(() => (part === 'kit' ? installFocusGlide(document) : undefined))

	// part=editor: the page editor and its long page, imported here only, so the other fixtures don't load it.
	const editorFixture = async () => {
		const [{ default: PageEditor }, { benchDoc }] = await Promise.all([import('@parasolui/editor/page-editor'), import('@parasolui/editor/bench')])
		return { PageEditor, doc: benchDoc(n) }
	}

	// part=palette: every row is something the palette finds.
	let paletteOpen = $state(part === 'palette')
	const registry = new ActionRegistry()
	const paletteItems: Item[] = part === 'palette' ? rows.map((r) => ({ id: r.id, label: name(r), group: 'Works', run: () => {} })) : []
</script>

{#snippet nothingYet()}<EmptyState icon="lucide:search-x" title="No favorites yet" description="Works you add to Favorites show up here." />{/snippet}

{#snippet works()}
	<ListPane items={rows} key={(r) => r.id} bind:selected label="Works">
		{#snippet row(r)}
			<ListRow title={name(r)} meta={`No. ${r.values.no}`} />
		{/snippet}
	</ListPane>
{/snippet}

<div class="perf" class:kit={!!part} data-testid="perf" data-rows={n} data-part={part}>
	{#if part === 'listpane'}
		{@render works()}
	{:else if part === 'datatable'}
		<DataTable {columns} {rows} key={(r) => r.id} bind:selected bind:sort label="Works">
			{#snippet cell(r, c)}{r.values[c.key]}{/snippet}
		</DataTable>
	{:else if part === 'kit'}
		<div class="kit-row">
			<DockPane side="start" label="List width" defaultSize={320}>
				<div class="kit-pane">
					<div class="kit-bar"><SegmentedControl bind:value={layout} options={LAYOUTS} label="Layout" /></div>
					{@render works()}
				</div>
			</DockPane>
			<main class="kit-main">
				<div class="kit-tools" role="group" aria-label="Tools" data-focus-glide>
					<Button size="sm" variant="secondary">Back</Button>
					<Button size="sm" variant="secondary">Skip</Button>
					<Button size="sm" variant="secondary">Mark</Button>
					<Button size="sm">Next</Button>
				</div>
				<p class="kit-note">Showing {layout}</p>
			</main>
		</div>
	{:else if part === 'menu'}
		<div class="kit-bar">
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}<Button {...props} size="sm" variant="secondary">Options</Button>{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content>
					{#each ['Rename', 'Duplicate', 'Move to', 'Copy link', 'Archive'] as label (label)}<DropdownMenu.Item>{label}</DropdownMenu.Item>{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</div>
		{@render works()}
	{:else if part === 'embedded'}
		<div class="page" data-testid="page">
			<div class="embed">
				<DesktopShell embedded={q.get('embedded') !== '0'}>
					<div class="half">{@render works()}</div>
					<div class="half">
						<SourceBrowser sources={[lucideIcons(() => import('@iconify-json/lucide/icons.json'))]} label="Pick an icon" railLabel="Icon sets" key={(it) => it.label} name={(it) => it.label} chosen={null} onpick={() => {}} autofocus={false}>
							{#snippet tile(it)}{it.label}{/snippet}
						</SourceBrowser>
					</div>
				</DesktopShell>
			</div>
		</div>
	{:else if part === 'mount'}
		<div class="mount" data-testid="mount">
			{#if mounted}
				{#each rows as r, i (r.id)}
					{#if what === 'tag'}<Tag hue={HUES[i % HUES.length]} label={name(r)} size="sm" />
					{:else if what === 'button'}<Button size="icon-sm" variant="ghost" aria-label={name(r)} {@attach shellTooltip({ text: name(r) })}><ParasolIcon name="lucide:list" /></Button>
					{:else if what === 'checkbox'}<Checkbox checked={!!r.values.favorite} aria-label={name(r)} />
					{:else if what === 'icon'}<ParasolIcon name="lucide:table" />
					{:else if what === 'badge'}<Badge variant="secondary">{name(r)}</Badge>
					{/if}
				{/each}
			{/if}
		</div>
	{:else if part === 'editor'}
		{#await editorFixture() then { PageEditor, doc }}
			<div class="editor"><PageEditor {doc} label="Long page" onchange={() => {}} /></div>
		{/await}
	{:else if part === 'palette'}
		<CommandPalette bind:open={paletteOpen} actions={registry} items={paletteItems} placeholder="Search mons" />
	{:else if part === 'two'}
		<div class="two" class:col={dir === 'col'}>
			{#each twins as t (t.k)}
				<div class="half" data-testid="half-{t.k}"><ViewHost source={t.source} view={t.view} paneId="catalog-perf-{t.k}" /></div>
			{/each}
		</div>
	{:else}
		<ViewHost bind:this={host} {source} {view} exportCSV importCSV paneId="catalog-perf" empty={withEmpty ? nothingYet : undefined} />
	{/if}
</div>

<style>
	.perf {
		height: 100dvh;
		background: var(--background);
	}
	/* The kit's list and table fill the page as they would a pane. */
	.kit {
		display: flex;
		flex-direction: column;
	}
	.editor {
		height: 100%;
		overflow: auto;
		overscroll-behavior: none;
	}
	.mount {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1);
		overflow: auto;
		overscroll-behavior: none;
	}
	.two {
		display: flex;
		height: 100%;
	}
	.two.col {
		flex-direction: column;
	}
	/* A page longer than the window, with an app embedded part way down. */
	.page {
		flex: 1;
		min-height: 0;
		overflow: auto;
		overscroll-behavior: none;
		padding-bottom: 100dvh;
	}
	.embed {
		height: 60dvh;
	}
	.half {
		flex: 1;
		min-width: 0;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.kit-row {
		position: relative;
		display: flex;
		flex: 1;
		min-height: 0;
	}
	.kit-pane {
		display: flex;
		flex-direction: column;
		height: 100%;
	}
	.kit-bar {
		padding: var(--parasol-inset);
	}
	.kit-main {
		flex: 1;
		min-width: 0;
		padding: var(--parasol-inset);
	}
	.kit-tools {
		display: flex;
		gap: var(--parasol-gap);
	}
	.kit-note {
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
</style>
