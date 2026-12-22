<!-- One page of text and its three ways to a database: `?by=source` (persistSource), `queue` (saveQueue), `query` (QuerySource). -->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'
	import { MemorySource, persistSource, QuerySource } from '@parasolui/views'
	import type { Field } from '@parasolui/views/core'
	import { saveQueue, type Change } from '@parasolui/ui/unsaved'

	const FIELDS: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }]
	const worker = new Worker(new URL('./store.worker.ts', import.meta.url), { type: 'module' })
	const asked = new Map<number, (value: unknown) => void>()
	let last = 0
	let waiting = $state(0)
	worker.onmessage = ({ data }) => {
		asked.get(data.id)?.(data.value === undefined || data.value === null ? null : JSON.parse(data.value))
		asked.delete(data.id)
		waiting = asked.size
	}
	const ask = (key: string, value?: unknown) =>
		new Promise<any>((done) => {
			asked.set(++last, done)
			waiting = asked.size
			worker.postMessage({ id: last, key, value: value === undefined ? undefined : JSON.stringify(value) })
		})

	type Page = { doc: unknown; save: (doc: unknown) => void }
	const ways: Record<string, () => Promise<Page>> = {
		async source() {
			const { source, ready } = persistSource(new MemorySource(FIELDS, [{ id: 'one', values: { name: 'One' } }]), { key: 'source', store: { load: (key) => ask(key), save: (key, saved) => ask(key, saved) } })
			await ready
			return { doc: source.body('one'), save: (doc) => source.setBody('one', doc) }
		},
		async queue() {
			const save = async ([change]: Change[], left: boolean) => {
				if (!left || change.at > ((await ask('queue'))?.at ?? 0)) await ask('queue', change)
			}
			const queue = saveQueue({ key: 'queue', save })
			await queue.ready
			return { doc: (await ask('queue'))?.value ?? null, save: (doc) => queue.put('one', doc) }
		},
		async query() {
			const source = new QuerySource(
				'query',
				FIELDS,
				{
					query: async () => ({ total: 0, start: 0, ids: [], rows: [], labels: {} }),
					records: async () => ({ rows: [{ id: 'one', values: {} }], labels: {}, bodies: { one: await ask('query') } }),
					saveBody: ({ doc }) => ask('query', doc),
				},
				{ keepUnsaved: 'query' },
			)
			await source.loadBody('one')
			return { doc: source.body('one'), save: (doc) => source.setBody('one', doc) }
		},
	}
	const page = ways[new URLSearchParams(location.search).get('by') ?? 'source']()
</script>

{#await page then { doc, save }}
	<PageEditor {doc} onchange={save} />
	<p data-testid="state">{waiting ? 'Saving' : 'Idle'}</p>
{/await}
