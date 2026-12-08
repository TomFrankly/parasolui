<!-- cn: a component's classes, a condition and a caller's classes in; one string out, the later class winning. -->
<script lang="ts">
	import { Input } from '@parasolui/ui/input'
	import { Switch } from '@parasolui/ui/switch'
	import { cn } from '@parasolui/ui/utils'

	let base = $state('flex items-center gap-2 px-2 text-label')
	let selected = $state(true)
	let extra = $state('px-4 text-foreground')
	const result = $derived(cn(base, selected && 'bg-muted font-medium', extra))
	const dropped = $derived(`${base} ${extra}`.split(/\s+/).filter((name) => name && !result.split(' ').includes(name)))
</script>

<div class="flex flex-col gap-3">
	<div class="grid max-w-md grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-label">
		<span class="text-muted-foreground">The part’s own</span>
		<Input bind:value={base} class="font-mono" aria-label="The part’s own classes" />
		<span class="text-muted-foreground">Only when selected</span>
		<label class="flex items-center gap-2"><Switch bind:checked={selected} aria-label="Selected" /><code>selected && 'bg-muted font-medium'</code></label>
		<span class="text-muted-foreground">The caller’s</span>
		<Input bind:value={extra} class="font-mono" aria-label="The caller’s classes" />
		<span class="text-muted-foreground">Result</span>
		<code class="rounded-md bg-background px-2 py-1.5 break-words select-text">{result || ' '}</code>
		<span class="text-muted-foreground">Dropped</span>
		<code>{dropped.join(' ') || 'nothing'}</code>
	</div>
	<p class="m-0 text-label text-muted-foreground">Edit either field or flip the switch. A false condition adds nothing. Where two classes set the same thing, the later one wins: the caller’s <code>px-4</code> replaces <code>px-2</code>. A size step and a color both start with <code>text-</code> and both stay.</p>
</div>
