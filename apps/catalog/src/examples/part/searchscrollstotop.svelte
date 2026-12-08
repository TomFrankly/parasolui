<!-- searchScrollsToTop: scroll the list down, then type. The list goes back to its top, where the first match is. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { formatOf } from '@parasolui/ui/humanize'
	import { Input } from '@parasolui/ui/input'
	import { scrollListToTop, searchScrollsToTop } from '@parasolui/ui/search-scroll'
	import { scrollStop } from '@parasolui/ui/desktop'
	import { Switch } from '@parasolui/ui/switch'

	const STATES = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming']

	let query = $state('')
	let on = $state(true)
	let list = $state<HTMLElement | null>(null)
	const found = $derived(STATES.filter((name) => name.toLowerCase().includes(query.trim().toLowerCase())))
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-sm flex-col gap-2">
		<div class="flex items-center gap-3">
			<Input bind:value={query} type="search" placeholder="Search the states" aria-label="Search the states" />
			<span class="flex-none text-label text-muted-foreground tabular-nums">{formatOf(found.length, STATES.length)}</span>
		</div>
		<!-- `on` off attaches nothing, to show what the helper prevents. -->
		<div bind:this={list} class="flex h-36 flex-col overflow-y-auto rounded-md bg-background p-1 text-body parasol-focus-inset" {@attach on ? searchScrollsToTop(query) : undefined} {@attach scrollStop()}>
			{#each found as name (name)}
				<span class="flex h-7 flex-none items-center px-2">{name}</span>
			{:else}
				<span class="px-2 py-1 text-label text-muted-foreground">No state matches.</span>
			{/each}
		</div>
		<div class="flex flex-wrap items-center gap-3 text-label">
			<label class="flex items-center gap-2"><Switch bind:checked={on} aria-label="searchScrollsToTop attached" /><code>searchScrollsToTop(query)</code> attached</label>
			<Button size="xs" variant="ghost" onclick={() => scrollListToTop(list)}>scrollListToTop(list)</Button>
		</div>
	</div>
	<p class="m-0 text-label text-muted-foreground">Scroll the list about halfway down, then type “a”. The list jumps to the top, so Alabama, the first match, is in view. Turn the switch off and do it again: the list stays where it was scrolled and the first matches sit above the view.</p>
</div>
