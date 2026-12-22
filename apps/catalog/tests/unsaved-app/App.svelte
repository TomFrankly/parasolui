<!--
	One page of text and its ways to a database: `?by=source` (persistSource), `queue` (saveQueue) and `query`
	(QuerySource) through a worker; `local` (persistSource in localStorage) and `http&db=<address>` (QuerySource over
	requests) with a name to type too; `sync` is a name whose save goes through a SyncTracker and fails.
-->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'
	import { MemorySource, persistSource, QuerySource } from '@parasolui/views'
	import type { DataSource, Field } from '@parasolui/views/core'
	import { SyncTracker } from '@parasolui/ui/sync'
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

	const sync = new SyncTracker()
	type Page = { doc: unknown; save: (doc: unknown) => void; source?: DataSource }
	const ways: Record<string, () => Promise<Page>> = {
		async source() {
			const { source, ready } = persistSource(new MemorySource(FIELDS, [{ id: 'one', values: { name: 'One' } }]), { key: 'source', store: { load: (key) => ask(key), save: (key, saved) => ask(key, saved) } })
			await ready
			return { doc: source.body('one'), save: (doc) => source.setBody('one', doc), source }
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
		async local() {
			const { source } = persistSource(new MemorySource(FIELDS, [{ id: 'one', values: { name: 'One' } }]), { key: 'local' })
			return { doc: source.body('one'), save: (doc) => source.setBody('one', doc), source }
		},
		async sync() {
			const source = new MemorySource(FIELDS, [{ id: 'one', values: { name: 'One' } }])
			source.subscribe(() => sync.run({ label: 'Name', save: () => Promise.reject(new Error('Down')) }))
			return { doc: null, save: () => {}, source }
		},
		async http() {
			const db = new URLSearchParams(location.search).get('db')
			// Plain text, so the browser sends it without asking the other server first.
			const send = (path: string, body: unknown = {}) => fetch(`${db}/${path}`, { method: 'POST', body: JSON.stringify(body) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error('refused'))))
			const row = async () => {
				const { name } = await send('read')
				return { id: 'one', values: { name } }
			}
			const source = new QuerySource(
				'http',
				FIELDS,
				{
					query: async () => ({ total: 1, windows: [{ rows: [await row()] }], labels: {} }),
					records: async () => ({ rows: [await row()], labels: {}, bodies: { one: (await send('read')).body } }),
					write: async ({ edits }) => (await send('name', edits.at(-1)!.value), { rows: [], labels: {} }),
					saveBody: ({ doc }) => send('body', doc),
				},
				{ keepUnsaved: 'http' },
			)
			source.want(0, 1)
			await source.loadBody('one')
			return { doc: source.body('one'), save: (doc) => source.setBody('one', doc), source }
		},
	}
	const by = new URLSearchParams(location.search).get('by') ?? 'source'
	const page = ways[by]()
</script>

{#await page then { doc, save, source }}
	{#if source}<input aria-label="Name" value={source.cell('one', 'name').value} onchange={(e) => source.write([{ row: 'one', field: 'name', value: e.currentTarget.value }])} />{/if}
	<!-- What another tab changed shows here too, so the next save has it. -->
	<PageEditor doc={source && by !== 'sync' ? source.body('one') : doc} onchange={save} />
	<p data-testid="state">{by === 'sync' ? sync.state : waiting ? 'Saving' : 'Idle'}</p>
{/await}
