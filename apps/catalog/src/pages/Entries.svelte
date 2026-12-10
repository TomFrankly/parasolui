<!--
  The database: the entries of the open view in a searchable list, and the selected one in a pane
  docked beside it (DockPane: resize it, hide it with ⌘\). On a phone the entry takes the page.
-->
<script lang="ts">
	import { DockPane, EmptyState, ListHeader, ListPane, ListRow, ListSearch, shellTooltip } from '@parasolui/ui/desktop'
	import { formatCount, formatOf } from '@parasolui/ui/text'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Tag } from '@parasolui/ui/tag'
	import { announce } from '@parasolui/ui/a11y'
	import { viewport } from '@parasolui/ui/viewport'
	import { untrack } from 'svelte'
	import { KIT_ORIGIN, entries, familyOf, haystack, isFamily, kindOf, type Entry } from '../catalog'
	import { line } from '../checks'
	import { checks, countOf, statusLine, themesOf } from '../checks.svelte'
	import { themeInfo } from '@parasolui/tokens/themes'
	import { CopyButton } from '@parasolui/ui/copy-button'
	import { canSave, draft, drafted, fileValue } from '../draft.svelte'
	import { theme } from '../theme.svelte'
	import { toaster } from '../toaster'
	import { ui } from '../ui.svelte'
	import { hasExample, loadExample } from '../examples'
	import { entryForSection } from '../section-entry'
	import EntryDetail from './EntryDetail.svelte'
	import Foundation from './Foundation.svelte'

	let { onmenu }: { onmenu?: () => void } = $props()

	const LIST_ID = 'catalog-list'
	let query = $state('')
	let list = $state<ListPane<Entry> | null>(null)
	let specimens = $state<Foundation | null>(null)
	let search = $state<HTMLInputElement | null>(null)
	/** On a phone: the entry is open over the list. */
	let reading = $state(false)

	const phone = $derived(viewport.phone)
	/** A Foundations page: its family's tokens as specimens, in place of the list. */
	const family = $derived(isFamily(ui.view) ? familyOf(ui.view) : null)
	/** The draft: the tokens changed here and not saved yet. */
	const inDraft = $derived(ui.view === 'draft')
	const title = $derived(family ? family.label : inDraft ? 'Draft' : ui.view === 'all' ? 'Everything' : kindOf(ui.view as Entry['kind']).label)
	const inView = $derived(family ? entries.filter((e) => e.family === family.id) : inDraft ? drafted() : ui.view === 'all' ? entries : entries.filter((e) => e.kind === ui.view))
	const ofTokens = $derived(Boolean(family) || inDraft || ui.view === 'token')
	// The lints are run again when the checks are looked at (the dev server reads the code as it is).
	$effect(() => {
		if (ui.view === 'check') void checks.refresh()
	})
	/** What the draft would break: a save waits until it's none. */
	const broke = $derived(checks.broken)
	const noun = $derived(inView.length === 1 ? (ofTokens ? 'token' : 'entry') : ofTokens ? 'tokens' : 'entries')

	let saving = $state(false)
	async function save() {
		saving = true
		const n = draft.count
		const result = await draft.save()
		saving = false
		if ('error' in result) toaster.error('Not saved', { description: result.error })
		else toaster.success(n === 1 ? 'Saved 1 change to the token files' : `Saved ${n} changes to the token files`)
	}
	/** What the search matches here: a number only where the entries have one (rules, flourishes), a path for tokens. */
	const searchHint = $derived(family ? 'Search these tokens by name, group or path' : ofTokens ? 'Search by name, group or path' : inView.some((e) => e.number) ? 'Search by name, group or number' : 'Search by name or group')
	const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean))
	/** Entries still waiting for an example (the goal: none). The button shows only where there are some. */
	const bare = $derived(family || inDraft ? [] : inView.filter((e) => !hasExample(e)))
	let onlyBare = $state(false)
	$effect(() => {
		if (!bare.length) onlyBare = false
	})
	const pool = $derived(onlyBare ? bare : inView)
	/** How well an entry's name matches: it starts with the words, has them, or only its text does (0 is best). */
	const nameRank = (e: Entry) => {
		const name = e.name.toLowerCase()
		return words.every((w) => name.startsWith(w) || name.includes(` ${w}`)) ? 0 : words.every((w) => name.includes(w)) ? 1 : 2
	}
	// A search puts entries named for it first ("segmented" finds SegmentedControl before a part that mentions it); the order stays within each rank.
	const shown = $derived.by(() => {
		if (!words.length) return pool
		const hits = pool.filter((e) => words.every((w) => haystack.get(e.id)!.includes(w)))
		return hits.map((e, i) => ({ e, i, r: nameRank(e) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.e)
	})
	const index = $derived(shown.findIndex((e) => e.id === ui.selected))
	// The entries ↑ ↓ step to have their examples loaded ahead (each loads when first shown), so
	// stepping draws the next one at once.
	$effect(() => {
		const at = index
		if (at < 0) return
		for (const e of [shown[at + 1], shown[at - 1]]) if (e) void loadExample(e.id)
	})
	/** Themes: the pane shows the look's Customizer (createLook) in place of the picked theme. */
	let customizing = $state(false)
	const CUSTOMIZER = entries.find((e) => e.id === 'part:createlook')
	// Picking another row, or leaving Themes, goes back to the entry.
	$effect(() => {
		void ui.selected
		void ui.view
		untrack(() => (customizing = false))
	})
	function customize() {
		customizing = !customizing
		if (customizing) {
			if (phone) reading = true
			else ui.entryOpen = true
		}
	}
	const entry = $derived(customizing && CUSTOMIZER ? CUSTOMIZER : (entries.find((e) => e.id === ui.selected) ?? null))
	const countText = $derived(words.length || onlyBare ? formatOf(shown.length, inView.length) : `${formatCount(inView.length)} ${noun}`)

	// The count is read out when a search changes it (debounced, rule 28).
	let announceTimer = 0
	$effect(() => {
		const n = shown.length
		if (!words.length) return
		clearTimeout(announceTimer)
		announceTimer = window.setTimeout(() => announce(n ? `${n} entries` : 'No entries match'), 600)
	})

	// Opening a section (or its entries changing) keeps the open entry only if it's one of them, else
	// picks the first, on a desktop (entryForSection): the lists and the Foundations pages alike.
	let lastView: string | null = null
	$effect(() => {
		const view = ui.view
		void inView
		untrack(() => {
			if (view !== lastView && lastView !== null) reading = false
			lastView = view
			const next = entryForSection(
				shown.map((e) => e.id),
				ui.selected,
				{ pickFirst: !phone },
			)
			if (next !== ui.selected) ui.selected = next
		})
	})

	// A new search picks its first row (rule 22), on a desktop.
	let last = ''
	$effect(() => {
		const key = `${ui.view}|${query}`
		const rows = shown
		untrack(() => {
			const changed = last !== '' && key !== last
			last = key
			if (!phone && changed && words.length && rows.length) ui.selected = rows[0].id
		})
	})

	function open(e: Entry) {
		customizing = false
		ui.selected = e.id
		if (phone) reading = true
		else ui.entryOpen = true
	}
	function step(by: number) {
		const next = shown[index + by]
		if (next) ui.selected = next.id
	}
	function meta(e: Entry) {
		if (e.kind === 'rule' || e.kind === 'flourish') return `#${e.number}`
		if (e.kind === 'check') return statusLine(e, true)
		if (e.kind === 'token' && inDraft) return draft.get(e) === undefined ? 'In another theme' : `${fileValue(e, theme.shown)} → ${draft.get(e)}`
		if (e.kind === 'token') return e.themed ? undefined : draft.value(e)
		return e.kind === 'theme' && theme.choice === e.theme ? 'In use' : undefined
	}

	$effect(() => {
		if (search && !phone && document.activeElement === document.body) search.focus({ preventScroll: true })
	})
</script>

{#snippet empty()}
	{#if inDraft && !words.length}
		<EmptyState icon="lucide:pencil-line" title="Nothing in the draft" description="Change a token’s value in its entry and it is listed here, ready to save or discard." />
	{:else}
		<EmptyState icon="lucide:search-x" title="No entries match “{query.trim()}”">
			{#snippet actions()}<Button size="sm" variant="secondary" onclick={() => (query = '')}>Clear search</Button>{/snippet}
		</EmptyState>
	{/if}
{/snippet}

{#snippet detail()}
	{#if entry}
		<EntryDetail
			{entry}
			position={!customizing && index >= 0 ? formatOf(index + 1, shown.length) : undefined}
			onprev={!customizing && index > 0 ? () => step(-1) : undefined}
			onnext={!customizing && index >= 0 && index < shown.length - 1 ? () => step(1) : undefined}
			onback={phone ? () => (reading = false) : undefined}
			onclose={phone ? undefined : () => (ui.entryOpen = false)}
			backLabel={title}
			stepKeys={family ? ['←', '→'] : ['↑', '↓']}
		/>
	{:else}
		<EmptyState icon="lucide:library" title="Pick an entry" />
	{/if}
{/snippet}

<div class="page">
	{#if phone && reading}
		{@render detail()}
	{:else}
		<div class="list">
			<ListHeader {title} count={countText} {onmenu} sidebarToggle>
				{#snippet actions()}
					{#if inDraft && draft.count}
						<CopyButton text={JSON.stringify(draft.edits, null, '\t')} label="Copy the draft as JSON" />
						<Button variant="ghost" size="sm" disabled={saving} onclick={() => draft.clear()}>Discard</Button>
						<span {@attach shellTooltip(!canSave ? 'Saving works in the catalog opened on this computer (npm run dev)' : broke.length ? `The draft breaks ${countOf(broke.length)}. Fix or discard those changes first.` : 'Write the draft to the token files and rebuild')}>
							<Button size="sm" disabled={saving || !canSave || broke.length > 0} onclick={save}>{saving ? 'Saving' : 'Save'}</Button>
						</span>
					{/if}
					{#if ui.view === 'theme'}
						<Button variant={customizing ? 'secondary' : 'ghost'} size="sm" aria-pressed={customizing} {@attach shellTooltip(customizing ? 'Back to the theme' : 'Customize the look on top of any theme: layout, tones, backdrop, glass')} onclick={customize}>
							<ParasolIcon name="lucide:sliders-horizontal" class="size-4" />Customize
						</Button>
					{/if}
					{#if bare.length}
						<Button variant={onlyBare ? 'secondary' : 'ghost'} size="icon-sm" aria-pressed={onlyBare} aria-label="Only entries with no example yet" {@attach shellTooltip(onlyBare ? 'Show every entry' : `Show only the ${formatCount(bare.length)} with no example yet`)} onclick={() => (onlyBare = !onlyBare)}>
							<ParasolIcon name="lucide:image-off" class="size-4" />
						</Button>
					{/if}
					{#if !phone && ui.entryOpen === false}
						<Button variant="ghost" size="icon-sm" aria-label="Show the entry pane" {@attach shellTooltip({ text: 'Show the entry pane', keys: '⌘\\' })} onclick={() => (ui.entryOpen = true)}>
							<ParasolIcon name="lucide:panel-right" class="size-4" />
						</Button>
					{/if}
				{/snippet}
			</ListHeader>
			<ListSearch bind:value={query} bind:input={search} list={family ? specimens : list} listId={LIST_ID} activeIndex={index} placeholder={searchHint} label="Search the catalog" />
			{#if inDraft && broke.length}
				<div class="broke" role="status">
					<ParasolIcon name="lucide:triangle-alert" class="size-4" />
					<div>
						<p class="broke-title">This draft breaks {countOf(broke.length)} in {themesOf(broke)}, so it can’t be saved yet.</p>
						{#each broke.slice(0, 3) as f (f.check + f.theme + f.token + f.on)}<p class="broke-line">{line(f, themeInfo)}</p>{/each}
						<Button size="sm" variant="secondary" onclick={() => ui.show(`check:${broke[0].check}`)}>{broke.length > 3 ? `See all ${broke.length}` : 'Open the check'}</Button>
					</div>
				</div>
			{/if}
			{#if family}
				{#if shown.length}
					<!-- One page a family: each family opens at its top, not at the last one's scroll. -->
					{#key family.id}
						<Foundation bind:this={specimens} items={shown} selected={ui.selected} rows={family.rows} label={title} listId={LIST_ID} onpick={open} />
					{/key}
				{:else}
					{@render empty()}
				{/if}
			{:else}
				<ListPane bind:this={list} items={shown} key={(e) => e.id} bind:selected={ui.selected} label={title} listId={LIST_ID} autoSelect={!phone} {query} onopen={open} {empty}>
					{#snippet row(e)}
						<ListRow title={e.name} meta={meta(e)}>
							{#snippet sub()}
								<Tag label={kindOf(e.kind).one} hue={kindOf(e.kind).hue} size="sm" />
								<span class="group">{e.group}</span>
								{#if e.origin !== KIT_ORIGIN}<Tag label={e.origin} hue="green" size="sm" />{/if}
							{/snippet}
						</ListRow>
					{/snippet}
				</ListPane>
			{/if}
		</div>
		{#if !phone}
			<DockPane id="catalog-entry" side="end" bind:open={ui.entryOpen} defaultSize={520} min={360} max={4000} room={240} label="Entry pane width">
				{@render detail()}
			</DockPane>
		{/if}
	{/if}
</div>

<style>
	.page {
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	.list {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	.broke {
		display: flex;
		gap: var(--parasol-space-2-5);
		flex: none;
		margin: var(--parasol-space-2) var(--parasol-space-3) 0;
		padding: var(--parasol-space-2-5) var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: color-mix(in oklab, var(--color-parasol-status-error) 12%, transparent);
		color: var(--color-parasol-status-error);
		& :global(svg) {
			flex: none;
			margin-top: var(--parasol-space-0-5);
		}
		& p {
			margin: 0 0 var(--parasol-space-1);
		}
		& :global(button) {
			margin-top: var(--parasol-space-1);
		}
	}
	.broke-title {
		font-size: var(--parasol-type-body);
		font-weight: 500;
	}
	.broke-line {
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-label);
		overflow-wrap: anywhere;
		user-select: text;
	}
	.group {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
</style>
