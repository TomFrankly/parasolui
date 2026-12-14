<!--
  The "try a formula" cell: a book's properties, a few example formulas, and the kit's formula
  editor over them. The cell paints at once with a still look-alike of the editor in the same box;
  the real editor (Live.svelte, its own chunk) replaces it as soon as it has loaded.
-->
<script lang="ts">
	import { onMount, type Component } from 'svelte'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { SegmentedControl, ShellTooltipHost } from '@parasolui/ui/desktop'
	import { EXAMPLES, ROW, documentOf } from './sample'

	type LiveProps = { source: string; version: number; root: HTMLElement; onedit?: (source: string) => void }

	let root = $state<HTMLElement | null>(null)
	let Live = $state<Component<LiveProps> | null>(null)
	/** The formula the editor starts from, and a count that restarts it when an example loads. */
	let source = $state(EXAMPLES[0].source)
	let version = $state(0)
	/** The editor's formula as it is now, to mark the example it still matches. */
	let current = $state(EXAMPLES[0].source)

	function load(example: (typeof EXAMPLES)[number]) {
		source = example.source
		current = example.source
		version++
	}

	onMount(() => {
		let live = true
		void import('./Live.svelte').then((m) => {
			if (live) Live = m.default as Component<LiveProps>
		})
		return () => {
			live = false
		}
	})

	/** The look-alike's formula: each chip as its property's name, functions, numbers and text in their colors. */
	const still = $derived.by(() => {
		const doc = documentOf(source)
		const parts: { text: string; kind: 'chip' | 'fn' | 'number' | 'string' | '' }[] = []
		for (const m of doc.source.matchAll(/\{\{ref:([^}]+)\}\}|"[^"]*"|\d+(?:\.\d+)?|[A-Za-z]+(?=\()|[^{"\dA-Za-z]+|[A-Za-z]+|./g)) {
			const t = m[0]
			const kind = m[1] ? 'chip' : t.startsWith('"') ? 'string' : /^\d/.test(t) ? 'number' : /^[A-Za-z]+$/.test(t) && doc.source[m.index + t.length] === '(' ? 'fn' : ''
			parts.push({ text: m[1] ? (doc.refs[m[1]]?.name ?? m[1]) : t, kind })
		}
		return parts
	})
	/** The list's next sections, as the editor shows them, for the look-alike of a tall cell. */
	const STILL_LIST = [
		{ section: 'Built-ins', rows: [['true', 'The boolean true.'], ['false', 'The boolean false.']] },
		{ section: 'Text', rows: [['concat', 'Joins text together.'], ['contains', 'Whether the text contains a value.'], ['format', 'Converts any value to text.']] },
	]
	const stillExample = $derived(EXAMPLES.find((e) => e.source === source) ?? EXAMPLES[0])
</script>

<div class="fx" bind:this={root} data-testid="formula-cell">
	<ul class="fx-props" aria-label="The book's properties">
		{#each ROW as p (p.key)}
			<li class="fx-prop">
				<ParasolIcon name={p.icon} class="size-3.5 shrink-0 text-muted-foreground" />
				<span class="text-muted-foreground">{p.name}</span>
				<span class="font-medium">{p.shown}</span>
			</li>
		{/each}
	</ul>
	<div class="fx-examples">
		<span class="fx-examples-label" aria-hidden="true">Examples</span>
		<!-- The loaded example, as the kit's one switcher look; none is chosen once the formula is edited away from it. -->
		<SegmentedControl
			value={EXAMPLES.find((e) => e.source === current)?.name ?? ''}
			options={EXAMPLES.map((e) => ({ value: e.name, label: e.name, title: e.about }))}
			label="Example formulas"
			fit={false}
			onchange={(name) => load(EXAMPLES.find((e) => e.name === name) ?? EXAMPLES[0])}
		/>
	</div>
	<div class="fx-editor">
		{#if Live && root}
			<Live {source} {version} {root} onedit={(s) => (current = s)} />
		{:else}
			<!-- The editor before it has loaded: its field, preview and list, still. -->
			<div class="fx-still leading-normal" aria-hidden="true">
				<div class="fx-still-input leading-snug">
					{#each still as part, i (i)}<span class={part.kind && `fx-still-${part.kind}`}>{part.text}</span>{/each}
				</div>
				<div class="fx-still-preview">
					<span class="fx-still-label font-semibold">Preview</span>
					<span class="fx-still-row"><span>{stillExample.result}</span><span class="fx-still-type font-medium leading-5">Type: {stillExample.type}</span></span>
				</div>
				<div class="fx-still-lower">
					<div class="fx-still-list">
						<span class="fx-still-section font-semibold">▾ Fields</span>
						{#each ROW as p, i (p.key)}
							<span class="fx-still-item" class:hl={i === 0}><span class="fx-still-pill font-medium">{p.name}</span><span class="text-muted-foreground">{String(p.value)}</span></span>
						{/each}
						{#each STILL_LIST as block (block.section)}
							<span class="fx-still-section font-semibold">▾ {block.section}</span>
							{#each block.rows as [name, about] (name)}
								<span class="fx-still-item"><span class="fx-still-pill font-medium">{name}</span><span class="truncate text-muted-foreground">{about}</span></span>
							{/each}
						{/each}
					</div>
					<div class="fx-still-pane min-w-65">
						<span class="fx-still-caps font-semibold">Fields</span>
						<span class="fx-still-name font-semibold">{ROW[0].name}</span>
						<span class="fx-still-caps fx-still-gap font-semibold">Value</span>
						<span class="fx-still-well">{ROW[0].shown}</span>
						<span class="fx-still-note text-muted-foreground">These examples use a text value, not this field's.</span>
						<span class="fx-still-caps fx-still-rule font-semibold">Examples</span>
						<span class="fx-still-well fx-still-example"><span class="fx-still-input-text"><span class="fx-still-chip">{ROW[0].name}</span>.upper()</span><span class="fx-still-gives text-muted-foreground">The text in uppercase</span></span>
					</div>
				</div>
			</div>
		{/if}
	</div>
	<ShellTooltipHost {root} />
</div>

<style>
	.fx {
		container-type: inline-size;
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		width: 100%;
		height: 100%;
		min-height: 0;
		padding: var(--parasol-space-3);
		background: var(--card);
		color: var(--card-foreground);
		font-family: var(--parasol-font-theme, var(--font-sans));
		font-size: var(--parasol-type-label);
	}
	.fx-props {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1-5);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.fx-prop {
		display: inline-flex;
		align-items: center;
		gap: var(--parasol-space-1);
		height: var(--parasol-space-6);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		background: var(--muted);
		white-space: nowrap;
	}
		.fx-examples {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		min-width: 0;
	}
	.fx-examples-label {
		margin-right: var(--parasol-space-1);
		color: var(--muted-foreground);
	}
	/* Narrow: the property list leaves out its icons, the examples their label. */
	@container (width < 24rem) {
		.fx-examples-label,
		.fx-prop :global(svg) {
			display: none;
		}
	}
	.fx-editor {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		padding-top: var(--parasol-space-2);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		overflow: hidden;
	}
	/* The look-alike copies the editor's measures, so nothing moves when it takes over. */
	.fx-still {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		gap: var(--parasol-space-2);
		font-family: var(--parasol-font-theme, var(--font-sans));
		font-size: var(--parasol-type-body);
	}
	.fx-still-input {
		min-height: 4.6em;
		margin: 0 var(--parasol-space-2);
		padding: var(--parasol-space-1-5) var(--parasol-space-2);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		font-family: var(--parasol-font-mono);
		white-space: pre-wrap;
	}
	.fx-still-chip {
		margin: 0 1px;
		padding: 0 var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-4);
		background: var(--parasol-tint-active);
		font-family: var(--parasol-font-theme, var(--font-sans));
		font-size: var(--parasol-type-label);
	}
	.fx-still-fn {
		color: var(--parasol-hue-purple-text);
	}
	.fx-still-number {
		color: var(--warning-text);
	}
	.fx-still-string {
		color: var(--parasol-hue-green-text);
	}
	.fx-still-preview {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1-5);
		padding: var(--parasol-space-2-5) var(--parasol-space-2);
		border-top: 1px solid var(--border);
		border-bottom: 1px solid var(--border);
	}
	.fx-still-label,
	.fx-still-row {
		min-height: var(--parasol-space-5);
		margin-block: 1px;
	}
	.fx-still-row {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--parasol-space-3);
	}
	.fx-still-lower {
		display: flex;
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}
	.fx-still-list {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 1px;
		min-width: 0;
		padding: 0 var(--parasol-space-5) 0 var(--parasol-space-2);
	}
	.fx-still-section,
	.fx-still-caps {
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
	.fx-still-section {
		padding: var(--parasol-space-3-5) var(--parasol-space-1-5) var(--parasol-space-1);
	}
	.fx-still-item {
		display: flex;
		flex: none;
		min-width: 0;
		gap: var(--parasol-space-2);
		height: var(--parasol-space-7);
		padding: var(--parasol-space-1) var(--parasol-space-2) var(--parasol-space-1) var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-6);
		white-space: nowrap;
	}
	.fx-still-item.hl {
		background: var(--parasol-tint-hover);
	}
	.fx-still-pill {
		padding: 0 var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-4);
		background: var(--parasol-tint-active);
	}
	/* The docs pane beside the list, where the editor has room for it (Live.svelte's docsPane, at 600px). */
	.fx-still-pane {
		display: none;
		flex-direction: column;
		width: 38%;
		margin-top: calc(-1 * var(--parasol-space-2));
		padding: var(--parasol-space-4);
		border-left: 1px solid var(--border);
	}
	@container (width >= 602px) {
		.fx-still-pane {
			display: flex;
		}
	}
	.fx-still-name {
		margin-top: var(--parasol-space-0-5);
		font-size: var(--parasol-type-title);
	}
	.fx-still-gap {
		margin: var(--parasol-space-6) 0 var(--parasol-space-2);
	}
	.fx-still-note {
		margin-top: var(--parasol-space-3-5);
	}
	.fx-still-rule {
		margin-top: var(--parasol-space-4);
		padding-top: var(--parasol-space-3-5);
		border-top: 1px solid var(--border);
		margin-bottom: var(--parasol-space-2);
	}
	.fx-still-well.fx-still-example {
		display: flex;
		flex-direction: column;
		padding: 0;
		overflow: hidden;
	}
	.fx-still-input-text {
		padding: var(--parasol-space-2) var(--parasol-space-2-5);
		font-family: var(--parasol-font-mono);
	}
	.fx-still-gives {
		padding: var(--parasol-space-1-5) var(--parasol-space-2-5) var(--parasol-space-2);
		border-top: 1px solid var(--border);
		background: var(--popover);
	}
	.fx-still-well {
		padding: var(--parasol-space-2) var(--parasol-space-2-5);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--muted);
	}
	.fx-still-type {
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-4);
		background: var(--parasol-tint-active);
		font-size: var(--parasol-type-label);
	}
</style>
