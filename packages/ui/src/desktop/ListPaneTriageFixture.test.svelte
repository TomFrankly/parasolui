<script lang="ts">
	import ListPane from './ListPane.svelte'

	let { triage = false }: { triage?: boolean } = $props()
	let items = $state(['a', 'b', 'c', 'd'])
	let selected = $state<string | null>('b')
	export function remove(id: string) {
		items = items.filter((x) => x !== id)
	}
</script>

<ListPane {items} key={(x) => x} bind:selected label="Mail" {triage} actions={(x) => [{ id: 'archive', label: 'Archive', icon: 'lucide:archive', keys: 'E', run: () => remove(x) }]}>
	{#snippet row(x)}<span>{x}</span>{/snippet}
</ListPane>
<input aria-label="Note" />
<output data-testid="selected">{selected}</output>
