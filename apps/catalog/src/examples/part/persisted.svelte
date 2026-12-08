<!-- persisted: a small form that survives a reload. Reset puts the defaults back. -->
<script lang="ts" module>
	import { persisted, readPersisted } from '@parasolui/ui/persisted.svelte'

	const KEY = 'parasol-catalog:example:persisted'
	const DEFAULTS = { name: 'Mocha', sidebar: 'open' as 'open' | 'rail', pinned: false }
	// Made once for the page, not once per visit to this example: it saves for as long as the page lives.
	const saved = persisted(KEY, { ...DEFAULTS })
</script>

<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { Button } from '@parasolui/ui/button'
	import { Input } from '@parasolui/ui/input'
	import { Switch } from '@parasolui/ui/switch'
	import { tick } from 'svelte'
	import Code from '../../example/Code.svelte'

	const SIDEBARS = [
		{ value: 'open', label: 'Open' },
		{ value: 'rail', label: 'Rail' },
	]
	const json = $derived(JSON.stringify(saved.current))
	const changed = $derived(json !== JSON.stringify(DEFAULTS))
	// What a fresh page would start from, read without making state.
	let onDisk = $state(JSON.stringify(readPersisted(KEY, DEFAULTS)))
	$effect(() => {
		void json
		// After persisted's own effect has written the change.
		void tick().then(() => (onDisk = JSON.stringify(readPersisted(KEY, DEFAULTS))))
	})
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-3 text-label">
		<Input class="w-36" bind:value={saved.current.name} aria-label="Name" placeholder="Name" />
		<label class="flex items-center gap-2 text-label">Sidebar
			<Select.Root type="single" bind:value={saved.current.sidebar}>
				<Select.Trigger size="sm" aria-label="Sidebar">{SIDEBARS.find((o) => o.value === saved.current.sidebar)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each SIDEBARS as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
				</Select.Content>
			</Select.Root>
		</label>
		<label class="flex items-center gap-2"><Switch bind:checked={saved.current.pinned} aria-label="Pinned" />Pinned</label>
	</div>
	<div class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-label">
		<span class="text-muted-foreground">In localStorage</span><code class="break-all">{onDisk}</code>
	</div>
	<div class="flex flex-wrap gap-2">
		<Button size="sm" variant="secondary" onclick={() => location.reload()}>Reload the page</Button>
		<Button size="sm" variant="ghost" disabled={!changed} onclick={() => (saved.current = { ...DEFAULTS })}>Reset</Button>
	</div>
	<p class="m-0 text-label text-muted-foreground">Change the three controls, then reload. They come back as you left them. A change deep inside the object saves too. Reset puts the defaults back.</p>
	<Code
		code={`import { persisted } from '@parasolui/ui/persisted.svelte'

const layout = persisted('myapp:layout', { name: 'Mocha', sidebar: 'open', pinned: false })

layout.current.sidebar = 'rail' // saved
<Input bind:value={layout.current.name} />`}
	/>
</div>
