<!--
  The header's Human / Agent switch, which the landing page and the docs share: Human shows the page,
  Agent what a coding agent should read instead. A radio group (one Tab stop; the arrow keys move and
  pick), drawn as a pill whose fill slides to the chosen side.

  It draws from server-rendered HTML before any script, like SiteHeader. A page that knows the choice
  before its first paint (the landing page's `?for=agent`) sets `data-for="agent"` on <html>, and the
  switch shows Agent from then on, before it hydrates. Hidden with scripts off, where it can't switch.
-->
<script module lang="ts">
	export type Audience = 'human' | 'agent'
</script>

<script lang="ts">
	type Props = {
		/** Who the page is for. */
		value?: Audience
		/** Called when the reader picks a side. */
		onchange?: (value: Audience) => void
		/** `menu`: for the foot of the phone menu, a finger's height with its label before it. */
		place?: 'header' | 'menu'
		/** Classes added to the switch. */
		class?: string
	}

	let { value = $bindable('human'), onchange, place = 'header', class: klass = '' }: Props = $props()

	const OPTIONS: { value: Audience; label: string }[] = [
		{ value: 'human', label: 'Human' },
		{ value: 'agent', label: 'Agent' },
	]
	let group = $state<HTMLElement | null>(null)

	function pick(next: Audience) {
		if (next === value) return
		value = next
		onchange?.(next)
	}

	function onkeydown(event: KeyboardEvent) {
		const at = OPTIONS.findIndex((o) => o.value === value)
		const to = { ArrowLeft: at - 1, ArrowUp: at - 1, ArrowRight: at + 1, ArrowDown: at + 1, Home: 0, End: OPTIONS.length - 1 }[event.key]
		if (to === undefined) return
		event.preventDefault()
		const next = OPTIONS[(to + OPTIONS.length) % OPTIONS.length]
		pick(next.value)
		group?.querySelector<HTMLElement>(`[data-who="${next.value}"]`)?.focus()
	}
</script>

{#if place === 'menu'}<span class="parasol-audience-label">Show the page for</span>{/if}
<div bind:this={group} class={['parasol-audience', place === 'menu' && 'parasol-audience-menu', klass]} data-value={value} role="radiogroup" aria-label="Show the page for" tabindex="-1" {onkeydown}>
	{#each OPTIONS as option (option.value)}
		<!-- button-ok: the switch's halves, drawn by its own CSS before the kit's stylesheet is here (the landing page prerenders it) -->
		<button type="button" class="parasol-audience-opt parasol-focus-inset" role="radio" data-who={option.value} aria-checked={value === option.value} tabindex={value === option.value ? 0 : -1} onclick={() => pick(option.value)}>{option.label}</button>
	{/each}
</div>

<style>
	/*
	 * The kit's one switcher look (SegmentedControl, Tabs, the landing page's window tabs): no track,
	 * the chosen option on a tint of its own, the others the hover tint, the same height, corner and
	 * type. Written out with the kit's variables (and their values until its stylesheet is here),
	 * since the header paints before it.
	 */
	.parasol-audience {
		--parasol-audience-gap: var(--parasol-space-1, 0.25rem);
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--parasol-audience-gap);
		flex-shrink: 0;
		font-size: var(--parasol-type-label, 0.8125rem);
	}
	/* The chosen side: the active tint, a pill that slides between the halves. */
	.parasol-audience::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		z-index: -1;
		width: calc((100% - var(--parasol-audience-gap)) / 2);
		border-radius: var(--parasol-radius-6, 0.375rem);
		background: var(--parasol-tint-active, color-mix(in srgb, var(--foreground) 13%, transparent));
		transition: transform var(--parasol-spring-snappy-duration, 0.2s) var(--parasol-spring-snappy, ease-out);
	}
	.parasol-audience[data-value='agent']::before,
	:global(:root[data-for='agent']) .parasol-audience::before {
		transform: translateX(calc(100% + var(--parasol-audience-gap)));
	}
	.parasol-audience-opt {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: calc(var(--parasol-control-h-md, 2rem) - var(--parasol-space-1, 0.25rem));
		margin: 0;
		padding: 0 0.5rem;
		border: 0;
		border-radius: var(--parasol-radius-6, 0.375rem);
		background: none;
		font: inherit;
		font-weight: 500;
		white-space: nowrap;
		color: var(--muted-foreground);
		cursor: pointer;
		transition:
			color var(--parasol-duration-fast, 0.1s),
			background-color var(--parasol-duration-fast, 0.1s);
	}
	/* Its target is the header's height. */
	.parasol-audience-opt::before {
		content: '';
		position: absolute;
		inset: -10px 0;
	}
	.parasol-audience-opt:hover {
		color: var(--foreground);
	}
	.parasol-audience-opt[aria-checked='false']:hover {
		background: var(--parasol-tint-hover, color-mix(in srgb, var(--foreground) 7%, transparent));
	}
	.parasol-audience-opt[aria-checked='true'],
	:global(:root[data-for='agent']) .parasol-audience-opt[data-who='agent'] {
		color: var(--foreground);
	}
	:global(:root[data-for='agent']) .parasol-audience-opt[data-who='human'] {
		color: var(--muted-foreground);
	}
	.parasol-audience-label {
		color: var(--muted-foreground);
	}
	.parasol-audience-menu .parasol-audience-opt {
		min-height: 40px;
		padding: 0 1rem;
	}
	@media (scripting: none) {
		.parasol-audience-label,
		.parasol-audience {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-audience::before {
			transition: none;
		}
	}
</style>
