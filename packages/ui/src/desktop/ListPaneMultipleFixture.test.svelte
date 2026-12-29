<script lang="ts">
	import ListPane from './ListPane.svelte'
	import { untrack } from 'svelte'
	import type { RowAction } from './row-actions'

	let { ids = ['a', 'b', 'c', 'd', 'e'], multiple = true, onopen, actions, selected = $bindable<string | null>('b'), picked = $bindable<string[]>([]) }: { ids?: string[]; multiple?: boolean; onopen?: (id: string) => void; actions?: (id: string) => RowAction[]; selected?: string | null; picked?: string[] } = $props()
	let items = $state(untrack(() => ids))
</script>

<ListPane {items} key={(i) => i} bind:selected bind:picked {multiple} label="Rows" heading={(i) => (i.startsWith('#') ? i : null)} {onopen} {actions}>
	{#snippet row(i)}<b>{i}</b>{/snippet}
</ListPane>
<button onclick={() => (items = items.filter((i) => i !== 'd'))}>Take d out</button>
<button onclick={() => (selected = 'a')}>Open a</button>
<output data-testid="said">{selected}|{picked.join('')}</output>
