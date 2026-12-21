<!--
  A list of 20,000 links that the page never holds whole. The "server" is a fake one in
  this page: a MemorySource answering each request with `answerPage`, after a delay you can set,
  so you can watch the rows near the screen arrive as grey bars fill in. Sort, filter and search go
  to the server; the status line under the view says what was asked last and how many pages the
  source holds. Grouping, calculations, the card layouts and Export as CSV are off, with their reason.
  Leave and Come Back draws the view again over a new source started from the rows the last one
  had (`initial`): they show in its first frame, and the server is asked again quietly.
-->
<script lang="ts">
	import { MemorySource, PagedSource, ViewHost } from '@parasolui/views'
	import { answerPage, makeView, pageParams, type Field, type PageRequest } from '@parasolui/views/core'
	import { Button } from '@parasolui/ui/button'
	import { Switch } from '@parasolui/ui/switch'
	import { SegmentedControl } from '@parasolui/ui/desktop'

	const opt = (id: string, label: string, hue: 'green' | 'red' | 'amber') => ({ id, label, hue })
	const FIELDS: Field[] = [
		{ id: 'url', name: 'Link', type: 'url', primary: true },
		{ id: 'status', name: 'Status', type: 'choice', options: [opt('ok', 'OK', 'green'), opt('broken', 'Broken', 'red'), opt('redirect', 'Redirect', 'amber')] },
		{ id: 'pages', name: 'Pages', type: 'number', description: 'How many pages link to it' },
		{ id: 'checked', name: 'Checked', type: 'date' },
	]
	const HOSTS = ['example.com', 'wikipedia.org', 'github.com', 'archive.org', 'notion.so', 'figma.com']
	const STATUS = ['ok', 'ok', 'ok', 'ok', 'redirect', 'broken']
	// The server's rows, made the same way each time.
	const server = new MemorySource(
		FIELDS,
		Array.from({ length: 20_000 }, (_, i) => ({
			id: `l${i}`,
			values: {
				url: `https://${HOSTS[i % HOSTS.length]}/${((i * 7919) % 20_000).toString(36)}`,
				status: STATUS[(i * 13) % STATUS.length],
				pages: 1 + ((i * 31) % 40),
				checked: `2026-11-${String(1 + (i % 30)).padStart(2, '0')}`,
			},
		})),
		{ raw: true },
	)

	let delay = $state('300')
	let failing = $state(false)
	let asked = $state<{ address: string; count: number }>({ address: '', count: 0 })
	const wait = (ms: number, signal: AbortSignal) =>
		new Promise<void>((resolve, reject) => {
			const t = setTimeout(resolve, ms)
			signal.addEventListener('abort', () => (clearTimeout(t), reject(new DOMException('Canceled', 'AbortError'))))
		})

	/** The fake server: what `fetch('/links?' + pageParams(req))` would answer. */
	async function fetchPage(req: PageRequest, signal: AbortSignal) {
		asked = { address: `/links?${decodeURIComponent(pageParams(req).toString())}`, count: asked.count + 1 }
		await wait(Number(delay), signal)
		if (failing) throw new Error('The server didn’t answer.')
		return answerPage(server, req)
	}

	let source = $state(new PagedSource(FIELDS, fetchPage, { pageSize: 100, maxPages: 10 }))
	/** A page left and come back to: a new source, started from the first page the last one held. */
	function revisit() {
		const old = source
		const rows = []
		for (let i = 0; i < old.pageSize; i++) {
			const id = old.rowAt(i)
			if (!id) break
			rows.push({ id, values: Object.fromEntries(FIELDS.map((f) => [f.id, old.cell(id, f.id).value])) })
		}
		source = new PagedSource(FIELDS, fetchPage, { pageSize: 100, maxPages: 10, initial: old.total === null ? undefined : { total: old.total, rows, query: old.query } })
	}
	// Shows as a list beside an open row, so the list can be tried over rows fetched a page at a time.
	const view = $state(makeView(FIELDS, { name: 'All links', sidePeek: { show: 'list' }, sorts: [{ field: 'checked', dir: 'desc' }] }))
</script>

<div class="flex h-[560px] min-h-0 flex-col gap-3">
	<div class="flex min-w-0 flex-wrap items-center gap-3 text-label">
		<span class="text-muted-foreground">Server delay</span>
		<SegmentedControl
			bind:value={delay}
			options={[
				{ value: '0', label: 'None', title: 'Answers at once' },
				{ value: '300', label: '0.3 s', title: 'Answers after 0.3 seconds' },
				{ value: '1500', label: '1.5 s', title: 'Answers after 1.5 seconds' },
			]}
			label="Server delay"
		/>
		<label class="flex items-center gap-2"><Switch bind:checked={failing} />Server fails</label>
		<Button variant="outline" size="sm" onclick={() => source.refresh()}>Refresh</Button>
		<Button variant="outline" size="sm" onclick={revisit}>Leave and Come Back</Button>
	</div>
	<div class="min-h-0 flex-1 overflow-hidden rounded-lg border">
		{#key source}<ViewHost {source} {view} />{/key}
	</div>
	<p class="truncate font-mono text-label text-muted-foreground" data-testid="paged-asked">
		{asked.count} requests · {source.total ?? '…'} links · pages held {source.held.join(', ') || 'none'} · last {asked.address}
	</p>
</div>
