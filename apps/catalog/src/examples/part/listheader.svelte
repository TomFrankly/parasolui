<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { ListHeader, ListPane, ListRow, SettingRow, shellTooltip } from '@parasolui/ui/desktop'
	import { formatCount } from '@parasolui/ui/text'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Switch } from '@parasolui/ui/switch'

	let phone = $state(false)
	let taps = $state(0)
	let notes = $state([
		{ id: '1', title: 'Trip plan' },
		{ id: '2', title: 'Groceries' },
	])
	let selected = $state<string | null>('1')

	function add() {
		const id = String(notes.length + 1)
		notes = [{ id, title: `Note ${id}` }, ...notes]
		selected = id
	}
</script>

<div class="flex flex-col gap-2">
	<div class="flex h-48 max-w-xs flex-col overflow-hidden rounded-lg border border-border">
		<ListHeader title="Notes" count={formatCount(notes.length)} onmenu={phone ? () => taps++ : undefined}>
			{#snippet actions()}
				<Button size="icon-sm" variant="ghost" aria-label="New note" onclick={add} {@attach shellTooltip('New note')}><ParasolIcon name="lucide:plus" class="size-4" /></Button>
			{/snippet}
		</ListHeader>
		<ListPane items={notes} key={(n) => n.id} bind:selected label="Notes" rowHeight="2.25rem">
			{#snippet row(n)}<ListRow title={n.title} />{/snippet}
		</ListPane>
	</div>
	<SettingRow label="On a phone (onmenu)"><Switch bind:checked={phone} aria-label="On a phone" /></SettingRow>
	<p class="text-label text-muted-foreground">Press + and watch the count. The title starts on the same edge as the rows under it. The switch shows the sidebar button a phone gets{taps ? ` (pressed ${taps} times)` : ''}.</p>
</div>
