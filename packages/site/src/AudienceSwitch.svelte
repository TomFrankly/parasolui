<!--
  The header's Human / Agent switch, which the landing page and the docs share: Human shows the page,
  Agent what a coding agent should read instead. In the header it is a dropdown: a button with the
  chosen side's icon and name, and a menu of Human and Agent (the arrow keys move, Enter picks, a pick
  or Escape closes it). In the phone menu, where there's room for both, it is a radio group (one Tab
  stop; the arrow keys move and pick), drawn as a pill whose fill slides to the chosen side.

  It draws from server-rendered HTML before any script, like SiteHeader. A page that knows the choice
  before its first paint (the landing page's `?for=agent`) sets `data-for="agent"` on <html>, and the
  switch shows Agent from then on, before it hydrates. Hidden with scripts off, where it can't switch.
  The menu is drawn by hand, like the rest of the header, since it paints before the kit is here.
-->
<script module lang="ts">
	export type Audience = 'human' | 'agent'
</script>

<script lang="ts">
	import { tick } from 'svelte'
	import SiteIcon from './SiteIcon.svelte'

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

	const OPTIONS: { value: Audience; label: string; icon: 'user' | 'bot' }[] = [
		{ value: 'human', label: 'Human', icon: 'user' },
		{ value: 'agent', label: 'Agent', icon: 'bot' },
	]
	let group = $state<HTMLElement | null>(null)
	let trigger = $state<HTMLButtonElement | null>(null)
	let menu = $state<HTMLElement | null>(null)
	let open = $state(false)
	const uid = $props.id()
	const menuId = `parasol-audience-${uid}`
	const chosen = $derived(OPTIONS.find((o) => o.value === value) ?? OPTIONS[0])

	const items = () => [...(menu?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]

	async function show(at?: 'first' | 'last') {
		open = true
		await tick()
		const list = items()
		const start = at === 'first' ? list[0] : at === 'last' ? list.at(-1) : list.find((i) => i.dataset.who === value)
		start?.focus()
	}

	function hide(refocus = true) {
		if (!open) return
		open = false
		if (refocus) trigger?.focus()
	}

	function choose(next: Audience) {
		pick(next)
		hide()
	}

	function onTriggerKey(event: KeyboardEvent) {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault()
			void show(event.key === 'ArrowDown' ? undefined : 'last')
		}
	}

	function onMenuKey(event: KeyboardEvent) {
		const list = items()
		const at = list.indexOf(document.activeElement as HTMLElement)
		const to = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: list.length - 1 }[event.key]
		if (to !== undefined) {
			event.preventDefault()
			list[(to + list.length) % list.length]?.focus()
		} else if (event.key === 'Escape') {
			event.preventDefault()
			event.stopPropagation()
			hide()
		} else if (event.key === 'Tab') {
			hide(false)
		}
	}

	// A press anywhere outside closes it, and goes on to what it was on.
	$effect(() => {
		if (!open) return
		const away = (event: PointerEvent) => {
			const at = event.target as Node
			if (!menu?.contains(at) && !trigger?.contains(at)) hide(false)
		}
		document.addEventListener('pointerdown', away, true)
		return () => document.removeEventListener('pointerdown', away, true)
	})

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

{#if place === 'header'}
	<div class={['parasol-audience-pick', klass]} data-value={value} data-open={open || undefined}>
		<!-- button-ok: the header draws from its prerendered HTML before the kit's stylesheet is on the landing page, so its dropdown carries its own look -->
		<button bind:this={trigger} type="button" class="parasol-audience-trigger parasol-focus-inset" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} aria-label="Show the page for: {chosen.label}" onclick={() => (open ? hide() : void show())} onkeydown={onTriggerKey}>
			<span class="parasol-audience-now">
				{#each OPTIONS as option (option.value)}
					<span class="parasol-audience-side" data-who={option.value}><SiteIcon name={option.icon} />{option.label}</span>
				{/each}
			</span>
			<span class="parasol-audience-chevron"><SiteIcon name="chevron" /></span>
		</button>
		<!-- Drawn only while open, as the kit's menus are: a menu that appears when its trigger is pressed. -->
		{#if open}
		<div bind:this={menu} id={menuId} class="parasol-audience-list" role="menu" aria-label="Show the page for" tabindex="-1" onkeydown={onMenuKey}>
			{#each OPTIONS as option (option.value)}
				<!-- button-ok: a row of the header's own menu, drawn before the kit's stylesheet is here -->
				<button type="button" class="parasol-audience-item" role="menuitemradio" data-who={option.value} aria-checked={value === option.value} tabindex="-1" onclick={() => choose(option.value)}>
					<SiteIcon name={option.icon} />
					<span>{option.label}</span>
					<span class="parasol-audience-check"><SiteIcon name="check" /></span>
				</button>
			{/each}
		</div>
		{/if}
	</div>
{:else}
	<span class="parasol-audience-label">Show the page for</span>
	<div bind:this={group} class={['parasol-audience', place === 'menu' && 'parasol-audience-menu', klass]} data-value={value} role="radiogroup" aria-label="Show the page for" tabindex="-1" {onkeydown}>
		{#each OPTIONS as option (option.value)}
			<!-- button-ok: the switch's halves, drawn by its own CSS before the kit's stylesheet is here (the landing page prerenders it) -->
			<button type="button" class="parasol-audience-opt parasol-focus-inset" role="radio" data-who={option.value} aria-checked={value === option.value} tabindex={value === option.value ? 0 : -1} onclick={() => pick(option.value)}>{option.label}</button>
		{/each}
	</div>
{/if}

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
	@media (hover: hover) {
		.parasol-audience-opt:hover {
			color: var(--foreground);
		}
	}
	@media (hover: hover) {
		.parasol-audience-opt[aria-checked='false']:hover {
			background: var(--parasol-tint-hover, color-mix(in srgb, var(--foreground) 7%, transparent));
		}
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

	/*
	 * The header's dropdown: a quiet button (no fill until hovered or open, like the header's links)
	 * with the chosen side's icon and name and a chevron, and a menu in the kit's menu look, written
	 * out with its tokens (and their values until its stylesheet is here).
	 */
	.parasol-audience-pick {
		position: relative;
		flex-shrink: 0;
		font-size: var(--parasol-type-label, 0.8125rem);
	}
	.parasol-audience-trigger {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		height: calc(var(--parasol-control-h-md, 2rem) - var(--parasol-space-1, 0.25rem));
		margin: 0;
		padding: 0 0.375rem 0 0.5rem;
		border: 0;
		border-radius: var(--parasol-radius-6, 0.375rem);
		background: none;
		font: inherit;
		font-weight: 500;
		white-space: nowrap;
		color: var(--foreground);
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transition: background-color var(--parasol-duration-fast, 0.1s);
	}
	/* Its target is the header's height. */
	.parasol-audience-trigger::before {
		content: '';
		position: absolute;
		inset: -10px 0;
	}
	.parasol-audience-pick[data-open] .parasol-audience-trigger {
		background: var(--parasol-tint-hover, color-mix(in srgb, var(--foreground) 7%, transparent));
	}
	@media (hover: hover) {
		.parasol-audience-trigger:hover {
			background: var(--parasol-tint-hover, color-mix(in srgb, var(--foreground) 7%, transparent));
		}
	}
	.parasol-audience-pick :global(.parasol-site-glyph) {
		width: 15px;
		height: 15px;
	}
	/* Both sides drawn on one spot, the chosen one shown: the button keeps its place as it changes. */
	.parasol-audience-now {
		display: inline-grid;
	}
	.parasol-audience-side {
		grid-area: 1 / 1;
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}
	.parasol-audience-pick[data-value='human'] .parasol-audience-side[data-who='agent'],
	.parasol-audience-pick[data-value='agent'] .parasol-audience-side[data-who='human'],
	:global(:root[data-for='agent']) .parasol-audience-side[data-who='human'] {
		visibility: hidden;
	}
	:global(:root[data-for='agent']) .parasol-audience-side[data-who='agent'] {
		visibility: visible;
	}
	.parasol-audience-chevron {
		display: inline-flex;
		color: var(--muted-foreground);
		transform: rotate(90deg);
		transition: transform var(--parasol-spring-snappy-duration, 0.2s) var(--parasol-spring-snappy, ease-out);
	}
	.parasol-audience-chevron :global(.parasol-site-glyph) {
		width: 13px;
		height: 13px;
	}
	.parasol-audience-pick[data-open] .parasol-audience-chevron {
		transform: rotate(-90deg);
	}
	.parasol-audience-list {
		position: absolute;
		z-index: 50;
		top: calc(100% + 0.375rem);
		right: 0;
		display: flex;
		flex-direction: column;
		width: max-content;
		min-width: 8rem;
		padding: 0.25rem;
		border: 1px solid var(--color-parasol-menu-border, var(--border));
		border-radius: calc(var(--radius, 0.5rem) - 2px);
		background: var(--color-parasol-menu-bg, var(--background));
		color: var(--foreground);
		box-shadow:
			0 2px 4px rgb(0 0 0 / 0.08),
			0 6px 12px -3px rgb(0 0 0 / 0.12),
			0 12px 24px -6px rgb(0 0 0 / 0.16);
		transform-origin: top right;
		animation: parasol-audience-in var(--parasol-duration-base, 0.15s) var(--parasol-ease-enter, ease-out);
	}
	@keyframes parasol-audience-in {
		from {
			opacity: 0;
			transform: scale(0.96);
		}
	}
	.parasol-audience-item {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 1.75rem;
		margin: 0;
		padding: 0 0.375rem;
		border: 0;
		border-radius: calc(var(--radius, 0.5rem) - 6px);
		background: none;
		font: inherit;
		text-align: left;
		color: var(--muted-foreground);
		cursor: pointer;
	}
	/* Highlighted (pointer or keyboard): the menu's highlight and no ring, as the kit's menu rows. */
	.parasol-audience-item:focus {
		outline: none;
		background: var(--color-parasol-menu-highlight, var(--parasol-tint-hover));
		color: var(--foreground);
	}
	@media (hover: hover) {
		.parasol-audience-item:hover {
			outline: none;
			background: var(--color-parasol-menu-highlight, var(--parasol-tint-hover));
			color: var(--foreground);
		}
	}
	.parasol-audience-check {
		display: inline-flex;
		margin-inline-start: auto;
		padding-inline-start: 1rem;
		visibility: hidden;
	}
	.parasol-audience-item[aria-checked='true'] .parasol-audience-check {
		visibility: visible;
	}

	@media (scripting: none) {
		.parasol-audience-label,
		.parasol-audience,
		.parasol-audience-pick {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-audience::before,
		.parasol-audience-chevron {
			transition: none;
		}
		.parasol-audience-list {
			animation: none;
		}
	}
</style>
