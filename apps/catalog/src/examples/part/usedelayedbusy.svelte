<!-- useDelayedBusy: three waits, each with a spinner that keeps the timing rules and one that doesn't. -->
<script module lang="ts">
	export const also = ['flourish:delay-spinner']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { useDelayedBusy } from '@parasolui/ui/delayed-busy.svelte'
	import ParasolIcon from '@parasolui/ui/icon.svelte'

	let waiting = $state(false)
	let lastWait = $state(0)
	let timer: ReturnType<typeof setTimeout> | undefined
	const busy = useDelayedBusy(() => waiting)
	$effect(() => () => clearTimeout(timer))

	function run(ms: number) {
		clearTimeout(timer)
		lastWait = ms
		waiting = true
		timer = setTimeout(() => (waiting = false), ms)
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-2">
		<Button size="sm" variant="secondary" onclick={() => run(150)}>Wait 150ms</Button>
		<Button size="sm" variant="secondary" onclick={() => run(420)}>Wait 420ms</Button>
		<Button size="sm" variant="secondary" onclick={() => run(1500)}>Wait 1.5s</Button>
	</div>
	<div class="grid max-w-sm grid-cols-[8rem_1fr] items-center gap-x-3 gap-y-2 text-label">
		<span class="text-muted-foreground">Shown at once</span>
		<span class="flex h-5 items-center">{#if waiting}<ParasolIcon name="lucide:loader-circle" class="size-4 animate-spin" />{/if}</span>
		<span class="text-muted-foreground">useDelayedBusy</span>
		<span class="flex h-5 items-center">{#if busy.current}<ParasolIcon name="lucide:loader-circle" class="size-4 animate-spin" />{/if}</span>
	</div>
	<p class="m-0 text-label text-muted-foreground">
		{lastWait ? `The last wait was ${lastWait}ms.` : 'Press a button.'} The first spinner shows for exactly as long as the wait, so a short one
		blinks. The second shows nothing before 300ms and then stays at least 500ms: the 150ms wait shows nothing, the 420ms one shows a steady
		half second instead of a flicker.
	</p>
</div>
