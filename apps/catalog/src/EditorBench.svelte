<!--
  The page editor on a long page, for timing: `#/editor-bench?blocks=5000` opens a page of
  that many blocks of every kind (`benchDoc`, @parasolui/editor/bench) in PageEditor; Run times typing,
  Enter, a 100-block paste and its undo, the pointer over the page, a grip drag and a box drawn from
  the margin (`runEditorBench`), and Load is the time from mounting to the first frame drawn.
  `run=1` runs once the page is drawn; `keys` and `moves` set how many letters and pointer moves, `only`
  which steps (`only=enter,paste`), and `cv=1` turns on content-visibility for the page's blocks (measured: not used). The results stay on `window.__editorBench` (by size) for
  tests/editor-bench.spec.ts, which runs 1k, 5k and 20k.
  `shell=1` opens the page in the page shell every app's page uses (@parasolui/views PageShell), so
  its table of contents watches the typing as it does in an app; `pictures=50` spreads that many
  pictures through the page. The steps include the first letter after the page opens, and a letter
  timed to the frame that draws it, in plain text and in a link with its format bar showing.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import PageEditor from '@parasolui/editor/page-editor'
	import { benchDoc, runEditorBench, timing, type Timing } from '@parasolui/editor/bench'
	import { Button } from '@parasolui/ui/button'
	import { DesktopShell, SegmentedControl } from '@parasolui/ui/desktop'
	import { PageShell } from '@parasolui/views'

	type Row = Record<string, Timing>
	const w = window as unknown as { __editorBench?: Record<number, Row>; __editorBenchState?: string }

	const q = new URLSearchParams(location.hash.split('?')[1] ?? '')
	const SIZES = [1000, 5000, 20000]
	let size = $state(q.get('blocks') ?? '1000')
	const blocks = $derived(Number(size))
	const shell = q.get('shell') === '1'
	const pictures = Number(q.get('pictures') ?? 0)
	let doc = $derived(benchDoc(blocks, { pictures }))
	let status = $state('loading')
	let step = $state('')
	let results = $state<Record<number, Row>>({})
	let mountedAt = 0
	let editorView: import('prosemirror-view').EditorView | undefined

	const frame = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))

	function setState(s: string) {
		status = s
		w.__editorBenchState = s
	}

	$effect.pre(() => {
		void blocks
		mountedAt = performance.now()
		setState('loading')
	})

	async function ready(v: import('prosemirror-view').EditorView) {
		editorView = v
		await frame()
		const load = performance.now() - mountedAt
		results = { ...results, [blocks]: { load: timing([load]) } }
		w.__editorBench = $state.snapshot(results)
		setState('ready')
		if (q.get('run') === '1') await run()
	}

	async function run() {
		if (!editorView || status === 'running') return
		setState('running')
		await tick()
		const n = blocks
		const keys = q.get('keys') ? Number(q.get('keys')) : undefined
		const moves = q.get('moves') ? Number(q.get('moves')) : undefined
		const out = await runEditorBench(editorView, {
			keys,
			moves,
			only: q.get('only')?.split(','),
			onstep: (s, sofar) => {
				step = s
				w.__editorBench = { ...$state.snapshot(results), [n]: { ...$state.snapshot(results)[n], ...sofar } }
			},
		})
		results = { ...results, [n]: { ...results[n], ...out.steps } }
		w.__editorBench = $state.snapshot(results)
		step = ''
		setState('done')
	}

	const NAMES: Record<string, string> = {
		load: 'Load',
		first: 'First letter after opening',
		type: 'Type a letter',
		frame: 'Type a letter, to its frame',
		link: 'Type in a link, to its frame',
		enter: 'Enter',
		paste: 'Paste 100 blocks',
		undo: 'Undo the paste',
		hover: 'Pointer over the page',
		nudge: 'Pointer moved after a letter',
		drag: 'Drag a block (per move)',
		drop: 'Drop',
		box: 'Box select (per move)',
	}
	const sizes = $derived(Object.keys(results).map(Number).sort((a, b) => a - b))
</script>

<DesktopShell fill="window">
	<main class="bench" data-testid="editor-bench" data-state={status}>
		<!-- fit-ok: three 3-letter options and a 3-letter button, about 200px: no width this page shows at runs out. -->
		<header class="bar">
			<SegmentedControl bind:value={size} options={SIZES.map((s) => ({ value: String(s), label: `${s / 1000}k` }))} label="Blocks on the page" />
			<Button onclick={run} disabled={status !== 'ready' && status !== 'done'}>Run</Button>
		</header>
		{#if status === 'running'}<p class="running" role="status">Running {step}…</p>{/if}
		{#if sizes.length}
			<table class="results" data-testid="editor-bench-results">
				<thead>
					<tr><th>Step (median / 95th, ms)</th>{#each sizes as s (s)}<th>{s.toLocaleString()}</th>{/each}</tr>
				</thead>
				<tbody>
					{#each Object.keys(NAMES) as name (name)}
						<tr>
							<td>{NAMES[name]}</td>
							{#each sizes as s (s)}
								<td>{results[s][name] ? `${results[s][name].median} / ${results[s][name].p95}` : ''}</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
		{#if shell}
			<div class="in-shell" class:far-off={q.get('cv') === '1'}>
				{#key blocks}
					<PageShell title="Long page" label="Long page" data-testid="editor-bench-page">
						{#snippet bar()}<span class="shell-bar">Long page</span>{/snippet}
						<div data-toc-content data-box-select-area>
							<PageEditor {doc} label="Long page" onchange={() => {}} onready={(e) => ready(e.view)} />
						</div>
					</PageShell>
				{/key}
			</div>
		{:else}
			<div class="page" class:far-off={q.get('cv') === '1'} data-box-select-area>
				{#key blocks}
					<PageEditor {doc} label="Long page" onchange={() => {}} onready={(e) => ready(e.view)} />
				{/key}
			</div>
		{/if}
	</main>
</DesktopShell>

<style>
	.bench {
		flex: 1;
		min-height: 0;
		overflow: auto;
		overscroll-behavior: none;
		padding: var(--parasol-space-6);
	}
	/* `shell=1`: the page shell scrolls itself, a window tall, with the results beside it. */
	.bench:has(.in-shell) {
		display: grid;
		grid-template: auto auto 1fr / 1fr auto;
		column-gap: var(--parasol-space-4);
		overflow: hidden;
	}
	.bench:has(.in-shell) .bar,
	.bench:has(.in-shell) .running {
		grid-column: 1 / -1;
	}
	.bench:has(.in-shell) .results {
		grid-area: 3 / 2;
		align-self: start;
	}
	.in-shell {
		grid-area: 3 / 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		overflow: hidden;
	}
	.shell-bar {
		color: var(--muted-foreground);
	}
	.bar {
		display: flex;
		gap: var(--parasol-space-3);
		align-items: center;
		margin-bottom: var(--parasol-space-4);
	}
	.running {
		margin: 0 0 var(--parasol-space-4);
		color: var(--muted-foreground);
	}
	.results {
		margin-bottom: var(--parasol-space-4);
		font-size: var(--parasol-type-body);
		border-collapse: collapse;
	}
	.results th,
	.results td {
		padding: var(--parasol-space-1) var(--parasol-space-3);
		text-align: right;
		border-bottom: 1px solid var(--border);
	}
	.results th:first-child,
	.results td:first-child {
		text-align: left;
	}
	/* `cv=1`: blocks far off screen skip layout and drawing (content-visibility), to measure whether it helps. */
	.far-off :global(.ProseMirror > *) {
		content-visibility: auto;
		contain-intrinsic-size: auto 1.75em;
	}
	.page {
		padding: var(--parasol-space-4) var(--parasol-space-8) var(--parasol-space-8);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
	}
</style>
