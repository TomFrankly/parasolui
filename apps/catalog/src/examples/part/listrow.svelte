<script lang="ts" module>
	export const also = ['part:rowactionforkey']
</script>

<!-- ListRow's slots: leading, title (a slug shown as words, or typed in place with Rename), mark, meta and the tag line; the star is a ListPane row action. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { ListPane, ListRow, SettingRow, type RowAction } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import { Switch } from '@parasolui/ui/switch'
	import { Tag } from '@parasolui/ui/tag'

	type Doc = { id: string; size: string; kind: 'PDF' | 'Sheet' | 'Notes' }
	const docs: Doc[] = [
		{ id: 'quarterly-report', size: '2.4 MB', kind: 'PDF' },
		{ id: 'launch_checklist', size: '18 KB', kind: 'Notes' },
		{ id: 'budget-2027', size: '310 KB', kind: 'Sheet' },
		{ id: 'interview-notes', size: '42 KB', kind: 'Notes' },
		{ id: 'brand-guidelines', size: '8.1 MB', kind: 'PDF' },
	]
	const HUE = { PDF: 'red', Sheet: 'green', Notes: 'amber' } as const

	let selected = $state<string | null>('quarterly-report')
	let starred = $state<string[]>(['budget-2027'])
	let words = $state(true)
	/** Names typed over the slugs, and the row whose title is a field right now. */
	let names = $state<Record<string, string>>({})
	let renaming = $state<string | null>(null)

	function star(id: string) {
		starred = starred.includes(id) ? starred.filter((s) => s !== id) : [...starred, id]
	}
	/** The row's star: clicked at its end, or S on the selected row (a row can't hold a button). */
	function rowActions(d: Doc): RowAction[] {
		const on = starred.includes(d.id)
		return [{ id: 'star', label: on ? 'Remove the star' : 'Star', icon: 'lucide:star', pressed: on, keys: 'S', run: () => star(d.id) }]
	}
</script>

<div class="flex flex-col gap-2">
	<div class="frame flex h-64 flex-col">
		<ListPane items={docs} key={(d) => d.id} bind:selected label="Documents" actions={rowActions}>
			{#snippet row(d)}
				{@const on = starred.includes(d.id)}
				{@const name = names[d.id] ?? d.id}
				{#snippet edit()}
					<InlineEdit value={name} editing label="Name of the document" oncommit={(text) => ((renaming = null), text && (names[d.id] = text))} oncancel={() => (renaming = null)} />
				{/snippet}
				<ListRow title={name} titleContent={renaming === d.id ? edit : undefined} slug={words && !names[d.id]} meta={d.size}>
					{#snippet leading()}<ParasolIcon name="lucide:file-text" class="size-5" />{/snippet}
					{#snippet mark()}{#if on}<ParasolIcon name="lucide:star" class="size-3" />{/if}{/snippet}
					{#snippet sub()}<Tag label={d.kind} hue={HUE[d.kind]} size="sm" />{/snippet}
				</ListRow>
			{/snippet}
		</ListPane>
	</div>
	<div><Button variant="outline" size="sm" disabled={!selected} onclick={() => (renaming = selected)}>Rename</Button></div>
	<SettingRow label="Show the slug as words"><Switch bind:checked={words} aria-label="Show the slug as words" /></SettingRow>
	<p class="caption">Star a row with the star at its end, or press S on the selected row: a row is an option in a listbox, so its actions are ListPane's <code>actions</code>, not buttons inside it. The star appears after the title and nothing shifts: its room is kept on every row. Rename turns the selected row's title into a field (<code>titleContent</code>): Enter keeps the name, Esc drops it.</p>
</div>

<style>
	.frame {
		overflow: hidden;
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
