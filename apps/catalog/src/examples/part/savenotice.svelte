<!-- SaveNotice: what it says when data can't be opened, a save fails, and work was kept aside. Each stand-in below is what a source or a saveQueue gives it. -->
<script lang="ts">
	import { SaveNotice, type Saves } from '@parasolui/ui/save-notice'
	import { KeptCopies } from '@parasolui/ui/unsaved'
	import Code from '../../example/Code.svelte'

	// Null: kept for this visit only.
	const kept = (why: 'changed' | 'gone' | 'refused', label: string, value: unknown) => {
		const copies = new KeptCopies(null)
		copies.keep({ of: label, label, why, value })
		return { copies }
	}
	let error = $state<string | null>('no connection')
	const failing: Saves = {
		get error() {
			return error
		},
		async flush() {
			error = null
			setTimeout(() => (error = 'no connection'), 1500)
		},
	}
	const states: Saves[] = [
		{ unreadable: 'damaged', raw: '{"rows":[', startAgain: () => false },
		{ unreadable: 'newer', raw: '{"version":3}' },
		failing,
		kept('changed', 'Meeting notes', { body: 'Bring the slides, and the long cable.' }),
		kept('gone', 'Packing list', { body: 'Passport, charger, a warm coat' }),
	]
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-col gap-1.5">
		{#each states as of, i (i)}<SaveNotice {of} variant="box" onreload={() => {}} />{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">Saved data that can’t be opened, or is from a newer version; changes that aren’t saved yet; and work kept aside: a page changed in two places, a row deleted meanwhile. An app shows one at a time, the worst first.</p>
	<Code
		code={`import { SaveNotice } from '@parasolui/ui/save-notice'

const notes = persistSource(source, { key: 'notes' })

<SaveNotice of={[notes, views]} />`}
	/>
</div>
