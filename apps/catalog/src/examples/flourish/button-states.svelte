<!-- Button states: a kit Button with `status`, saving for as long as you choose, then working or failing. -->
<script lang="ts">
	import { Button, type ButtonStatus } from '@parasolui/ui/button'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'

	const WAITS = [
		{ value: '150', label: 'Quick' },
		{ value: '1500', label: 'Slow' },
		{ value: 'fail', label: 'Fails' },
	]
	let wait = $state('1500')
	let status = $state<ButtonStatus>('idle')
	let timer: ReturnType<typeof setTimeout> | undefined
	$effect(() => () => clearTimeout(timer))

	function save() {
		status = 'pending'
		clearTimeout(timer)
		timer = setTimeout(
			() => {
				status = wait === 'fail' ? 'error' : 'done'
				if (status === 'done') timer = setTimeout(() => (status = 'idle'), 2000)
			},
			wait === 'fail' ? 1200 : Number(wait),
		)
	}
</script>

<div class="flex flex-col gap-3">
	<SegmentedControl label="How the save goes" bind:value={wait} options={WAITS} />
	<div class="flex items-center gap-2">
		<Button size="sm" variant="secondary">Cancel</Button>
		<Button size="sm" {status} pendingLabel="Saving…" doneLabel="Saved" onclick={save}>
			<ParasolIcon name="lucide:send" />Save to Notion
		</Button>
		<Button size="icon-sm" variant="outline" aria-label="Sync" {status} onclick={save}><ParasolIcon name="lucide:refresh-cw" /></Button>
	</div>
	<p class="m-0 text-label text-muted-foreground">
		Press Save. The button keeps its width the whole time. A quick save shows no spinner at all (it waits 300ms); a slow one shows it
		for at least 500ms, then draws a check. A failed one shows Retry with a small shake, and pressing it tries again. An icon button shows
		only the icons.
	</p>
</div>
