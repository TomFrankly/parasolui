<!--
  Rule 42: the kit's three size classes with their widths (BREAKPOINTS), a sketch of the layout each
  one starts with, and the one this window is in now (viewport.size). Resize the window to move it.
-->
<script lang="ts">
	import { Prose } from '@parasolui/ui/desktop'
	import { BREAKPOINTS, viewport, type SizeClass } from '@parasolui/ui/viewport.svelte'

	const CLASSES: { id: SizeClass; name: string; range: string; layout: string }[] = [
		{ id: 'phone', name: 'phone', range: `below ${BREAKPOINTS.phone}px`, layout: 'One pane at a time. The sidebar is a drawer.' },
		{ id: 'compact', name: 'compact', range: `${BREAKPOINTS.phone} to ${BREAKPOINTS.compact - 1}px`, layout: 'Side by side. The sidebar starts as a rail.' },
		{ id: 'wide', name: 'wide', range: `${BREAKPOINTS.compact}px and up`, layout: 'Side by side. The sidebar starts open.' },
	]
	let width = $state(innerWidth)
</script>

<svelte:window bind:innerWidth={width} />

<div class="wrap">
	<ul class="classes">
		{#each CLASSES as c (c.id)}
			{@const now = viewport.size === c.id}
			<li class="class" aria-current={now ? 'true' : undefined}>
				<span class="sketch h-9 w-14" data-size={c.id} aria-hidden="true">
					<span class="side"></span>
					<span class="list"></span>
					<span class="detail"></span>
				</span>
				<span class="text">
					<span class="head">
						<code class="name font-medium">{c.name}</code>
						<span class="range">{c.range}</span>
						{#if now}<span class="now font-medium">This window</span>{/if}
					</span>
					<span class="layout leading-snug">{c.layout}</span>
				</span>
			</li>
		{/each}
	</ul>
	<Prose tone="muted">This window is {width}px wide, so <code>viewport.size</code> is “{viewport.size}”. Drag the window’s edge across {BREAKPOINTS.phone}px or {BREAKPOINTS.compact}px and the highlighted row changes.</Prose>
</div>

<style>
	.wrap {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
	}
	.classes {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.class {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
		padding: var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		&[aria-current] {
			background: var(--parasol-tint-active);
		}
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		min-width: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--parasol-space-0-5) var(--parasol-space-2);
	}
	.name {
		font-size: var(--parasol-type-body);
		color: var(--foreground-strong);
	}
	.range {
		font-size: var(--parasol-type-label);
		font-variant-numeric: tabular-nums;
		color: var(--muted-foreground);
	}
	.now {
		font-size: var(--parasol-type-caption);
		color: var(--color-parasol-status-info);
	}
	.layout {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}

	/* The layout a size class starts with: sidebar, list, detail. */
	.sketch {
		display: flex;
		flex: none;
		gap: var(--parasol-space-0-5);
		padding: var(--parasol-space-0-5);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.sketch span {
		border-radius: var(--parasol-space-0-5);
		background: var(--parasol-tint-active);
	}
	.sketch .side {
		flex: 0 0 28%;
	}
	.sketch .list {
		flex: 0 0 26%;
	}
	.sketch .detail {
		flex: 1;
	}
	/* compact: the sidebar is a rail. */
	.sketch[data-size='compact'] .side {
		flex-basis: 10%;
	}
	/* phone: one pane, the sidebar off screen. */
	.sketch[data-size='phone'] .side,
	.sketch[data-size='phone'] .detail {
		display: none;
	}
	.sketch[data-size='phone'] .list {
		flex: 1;
	}
</style>
