<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { onMount } from 'svelte'
	import { offline } from '@parasolui/ui/offline'
	import { createToaster, Toaster } from '@parasolui/ui/toast'

	const toaster = createToaster()
	/** Each tab's draft is its own (`?tab=b`), so one tab's save can't stand in for the other's. */
	const key = `draft${new URLSearchParams(location.search).get('tab') ?? ''}`
	let draft = $state(localStorage.getItem(key) ?? '')
	function save() {
		if (draft === 'fail') throw new Error('No room')
		localStorage.setItem(key, draft)
	}
	onMount(() => offline.start({ toaster, beforeReload: save }))
	let picker = $state<Promise<typeof import('./Emoji.svelte')> | null>(null)
	let late = $state<Promise<{ default: string }> | null>(null)
</script>

<h1>Build {__BUILD__}</h1>
<label>Draft <input bind:value={draft} /></label>
<Button onclick={() => (late = import('./late'))}>Open screen</Button>
{#await late then screen}
	{#if screen}<p data-testid="late">{screen.default}</p>{/if}
{:catch}
	<p data-testid="late">Couldn’t load</p>
{/await}
<Button onclick={() => (picker = import('./Emoji.svelte'))}>Choose emoji</Button>
{#await picker then it}
	{#if it}<it.default />{/if}
{/await}
<Toaster {toaster} />
