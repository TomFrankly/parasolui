<!-- saveQueue: a note saved to a slow database (localStorage here, a second late). Close or reload mid-save and the next visit has the last words. -->
<script lang="ts" module>
	import { saveQueue, type Change } from '@parasolui/ui/unsaved'

	const TABLE = 'parasol-catalog:example:savequeue'
	type Row = { value: string | null; at: number }
	const read = (): Row => JSON.parse(localStorage.getItem(TABLE) ?? '{"value":"","at":0}')
	/** The stand-in database: every save takes a second. */
	async function save([change]: Change<string>[], left: boolean) {
		await new Promise((done) => setTimeout(done, 1000))
		if (!left || change.at > read().at) localStorage.setItem(TABLE, JSON.stringify({ value: change.value, at: change.at }))
	}
	// Made once for the page, not once per visit to this example.
	const queue = saveQueue<string>({ key: TABLE, save })
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Textarea } from '@parasolui/ui/textarea'
	import Code from '../../example/Code.svelte'

	let text = $state('')
	let ready = $state(false)
	void queue.ready.then(() => {
		text = read().value ?? ''
		ready = true
	})
</script>

<div class="flex flex-col gap-3">
	<Textarea bind:value={text} disabled={!ready} oninput={() => queue.put('note', () => text)} aria-label="Note" placeholder="Write a note" />
	<div class="flex flex-wrap items-center gap-3">
		<Button size="sm" variant="secondary" onclick={() => location.reload()}>Reload the page</Button>
		<span class="text-label text-muted-foreground" role="status">{queue.unsaved ? 'Saving' : 'Saved'}</span>
	</div>
	<p class="m-0 text-label text-muted-foreground">Type, then reload while it says Saving. The save never finished, and your words are still here.</p>
	<Code
		code={`import { saveQueue } from '@parasolui/ui/unsaved'

const queue = saveQueue<Note>({ key: 'notes', save: (changes, left) => db.save(changes, left) })
await queue.ready // what the last visit left is saved: read the notes now

queue.put(note.id, () => note)
queue.remove(note.id)`}
	/>
</div>
