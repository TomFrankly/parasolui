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
	.parasol-audience {
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template-columns: 1fr 1fr;
		flex-shrink: 0;
		padding: 3px;
		border-radius: 999px;
		box-shadow: inset 0 0 0 1px var(--parasol-edge-hair, var(--border));
		font-size: 0.8125rem;
	}
	/* The chosen side: a pill of the text color that slides between the halves. */
	.parasol-audience::before {
		content: '';
		position: absolute;
		top: 3px;
		bottom: 3px;
		left: 3px;
		z-index: -1;
		width: calc(50% - 3px);
		border-radius: 999px;
		background: var(--foreground-strong);
		transition: transform var(--parasol-spring-snappy-duration, 0.2s) var(--parasol-spring-snappy, ease-out);
	}
	.parasol-audience[data-value='agent']::before,
	:global(:root[data-for='agent']) .parasol-audience::before {
		transform: translateX(100%);
	}
	.parasol-audience-opt {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 26px;
		margin: 0;
		padding: 0 12px;
		border: 0;
		border-radius: 999px;
		background: none;
		font: inherit;
		font-weight: 600;
		white-space: nowrap;
		color: var(--muted-foreground);
		cursor: pointer;
		transition: color var(--parasol-duration-fast, 0.1s);
	}
	/* Its target is the header's height. */
	.parasol-audience-opt::before {
		content: '';
		position: absolute;
		inset: -10px 0;
	}
	.parasol-audience-opt:hover {
		color: var(--foreground-strong);
	}
	.parasol-audience-opt[aria-checked='true'],
	:global(:root[data-for='agent']) .parasol-audience-opt[data-who='agent'] {
		color: var(--background);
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
	@media (max-width: 719.98px) {
		.parasol-audience:not(.parasol-audience-menu) .parasol-audience-opt {
			padding: 0 0.5rem;
		}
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
