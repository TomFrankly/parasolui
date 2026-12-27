<!-- SaveNotice: what it says when data can't be opened, a save fails, and work was kept aside. Each stand-in below is what a source or a saveQueue gives it. -->
<script lang="ts" module>
	export const also = ['part:mergevalue']
</script>

<script lang="ts">
	import { mergeDoc } from '@parasolui/ui/merge-values'
	import { SaveNotice, type Saves } from '@parasolui/ui/save-notice'
	import { KeptCopies } from '@parasolui/ui/unsaved'
	import Code from '../../example/Code.svelte'

	// Null: kept for this visit only.
	const kept = (why: 'changed' | 'gone' | 'refused', label: string, value: unknown) => {
		const copies = new KeptCopies(null)
		copies.keep({ of: label, label, why, value })
		return { copies }
	}
	// One note, changed here and in another tab: `mergeDoc` keeps this side's words where both changed a line, and says so.
	const was = 'Bring the slides.\nRoom 4'
	const [mine, theirs] = ['Bring the slides, printed.\nRoom 4', 'Bring the slides, and the long cable.\nRoom 12']
	const conflict = mergeDoc(was, mine, theirs).conflict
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
		...(conflict ? [kept('changed', 'Meeting notes', { body: theirs })] : []),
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
