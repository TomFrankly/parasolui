<!--
  The Look lab's panel (dev only, from the dev menu): the landing-pop gallery's ideas as controls on
  the real page, each named with the gallery's number. It sits over the bottom right corner, folds
  down to its title bar, and scrolls inside itself. "Copy settings" copies the choices that differ
  from the page as it ships, as JSON, to paste back.
-->
<script lang="ts">
	import { mount, unmount } from 'svelte'
	import { Button } from '@parasolui/ui/button'
	import * as Select from '@parasolui/ui/select'
	import { Switch } from '@parasolui/ui/switch'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { SegmentedControl, shellTooltip } from '@parasolui/ui/desktop'
	import { lab, picks, reset, wire, HERO, STRENGTHS, STRENGTH_OF, TACTS, EDGES, HEADS, WINDOWS, BANDS, BENTOS, CARDS, CARDS_RESIZE, type HeroBg } from './lab.svelte'
	import TactSwitch from './lab/TactSwitch.svelte'
	import CompareButtons from './lab/CompareButtons.svelte'

	let { open = $bindable(false) }: { open?: boolean } = $props()

	const PANEL = 'parasolui-site:look-lab-panel'
	let folded = $state(localStorage.getItem(PANEL) === 'folded')
	$effect(() => localStorage.setItem(PANEL, folded ? 'folded' : 'open'))

	wire()

	/** The label of a value among choices. */
	const named = <T extends string>(list: { value: T; label: string }[], v: T) => list.find((c) => c.value === v)?.label ?? v

	function pickHero(v: string) {
		lab.hero = v as HeroBg
		const s = STRENGTH_OF[lab.hero]
		if (s) lab.strength = s
	}

	// 16: the switch in the header, while it's on.
	$effect(() => {
		if (!lab.tactSwitch) return
		const before = document.getElementById('theme-btn')
		if (!before) return
		const host = document.createElement('div')
		host.className = 'lab-tact-switch parasol-desktop'
		before.before(host)
		const app = mount(TactSwitch, { target: host })
		return () => {
			void unmount(app)
			host.remove()
		}
	})
	// The kit's Buttons beside the hero's, to compare them with tactility on.
	$effect(() => {
		if (!lab.compare) return
		const cta = document.querySelector('.lp-cta')
		if (!cta) return
		const host = document.createElement('span')
		host.className = 'lab-compare parasol-desktop'
		cta.append(host)
		const app = mount(CompareButtons, { target: host })
		return () => {
			void unmount(app)
			host.remove()
		}
	})

	let copied = $state(false)
	async function copy() {
		await navigator.clipboard.writeText(JSON.stringify(picks()))
		copied = true
		setTimeout(() => (copied = false), 1600)
	}

	/** Escape closes the panel when focus is in it (and not in one of its open menus, which close first). */
	function escape(node: HTMLElement) {
		const onkeydown = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || e.defaultPrevented) return
			open = false
		}
		node.addEventListener('keydown', onkeydown)
		return () => node.removeEventListener('keydown', onkeydown)
	}
</script>

{#snippet choose<T extends string>(label: string, list: { value: T; label: string }[], value: T, set: (v: T) => void, note?: string)}
	<div class="lab-row lab-row-select">
		<span class="lab-label">{label}</span>
		<Select.Root type="single" {value} onValueChange={(v) => set(v as T)}>
			<Select.Trigger size="sm" aria-label={label} class="lab-select">{named(list, value)}</Select.Trigger>
			<Select.Content align="end">
				{#each list as c (c.value)}
					<Select.Item value={c.value} label={c.label} />
				{/each}
			</Select.Content>
		</Select.Root>
	</div>
	{#if note}<p class="lab-note">{note}</p>{/if}
{/snippet}

{#snippet toggle(label: string, checked: boolean, set: (v: boolean) => void, note?: string)}
	<label class="lab-row">
		<span class="lab-label">{label}</span>
		<Switch {checked} onCheckedChange={set} />
		{#if note}<span class="lab-note">{note}</span>{/if}
	</label>
{/snippet}

{#if open}
	<section class="lab-panel" aria-label="Look lab" data-folded={folded || undefined} {@attach escape}>
		<header class="lab-head">
			<h2>Look lab</h2>
			<span class="lab-sr" role="status">{copied ? 'Settings copied' : ''}</span>
			<Button variant="ghost" size="sm" onclick={copy}>
				<ParasolIcon name={copied ? 'lucide:check' : 'lucide:copy'} />{copied ? 'Copied' : 'Copy settings'}
			</Button>
			<Button variant="ghost" size="icon-sm" aria-label={folded ? 'Expand' : 'Collapse'} aria-expanded={!folded} onclick={() => (folded = !folded)} {@attach shellTooltip(folded ? 'Expand' : 'Collapse')}>
				<ParasolIcon name={folded ? 'lucide:chevron-up' : 'lucide:chevron-down'} />
			</Button>
			<Button variant="ghost" size="icon-sm" aria-label="Close" onclick={() => (open = false)} {@attach shellTooltip('Close')}>
				<ParasolIcon name="lucide:x" />
			</Button>
		</header>
		{#if !folded}
			<div class="lab-body">
				<h3>Hero background</h3>
				{@render choose('Background', HERO, lab.hero, pickHero, 'Off in High Contrast themes.')}
				{#if STRENGTH_OF[lab.hero]}
					<div class="lab-row">
						<span class="lab-label">Strength</span>
						<SegmentedControl bind:value={lab.strength} options={STRENGTHS} label="Strength" fit={false} />
					</div>
				{/if}

				<h3>Tactility</h3>
				<div class="lab-row">
					<span class="lab-label">13–15 · Tactility</span>
					<SegmentedControl bind:value={lab.tact} options={TACTS} label="Tactility" fit={false} />
				</div>
				<div class="lab-row">
					<span class="lab-label">18–19 · Raised edges</span>
					<SegmentedControl bind:value={lab.edge} options={EDGES} label="Raised edges" fit={false} />
				</div>
				{@render toggle('16 · Tactility switch in the header', lab.tactSwitch, (v) => (lab.tactSwitch = v), 'Hidden below 560px wide: no room.')}
				{@render toggle('20 · Accent rim on the window', lab.rim, (v) => (lab.rim = v))}
				{@render toggle('21 · Keycaps', lab.keycaps, (v) => (lab.keycaps = v), 'Shows with Tactility on.')}
				{@render toggle('Kit Buttons beside the hero’s', lab.compare, (v) => (lab.compare = v), 'To compare. Not an option for the page.')}

				<h3>Headline</h3>
				{@render choose('Headline', HEADS, lab.head, (v) => (lab.head = v))}

				<h3>Window</h3>
				{@render choose('Under the window', WINDOWS, lab.window, (v) => (lab.window = v))}

				<h3>Sections</h3>
				{@render toggle('29 · Numbered labels', lab.labels, (v) => (lab.labels = v))}
				{@render choose('Between sections', BANDS, lab.bands, (v) => (lab.bands = v))}

				<h3>Also in the kit</h3>
				{@render choose('Cells', BENTOS, lab.bento, (v) => (lab.bento = v))}

				<h3>Motion</h3>
				{@render toggle('37 · Rise in once', lab.reveal, (v) => (lab.reveal = v), 'Off under Reduce motion.')}

				<h3>Demo cards</h3>
				{@render choose('Cards', CARDS, lab.cards, (v) => (lab.cards = v), CARDS_RESIZE.includes(lab.cards) ? 'Changes the cards’ height.' : undefined)}

				<div class="lab-foot">
					<Button variant="outline" size="sm" onclick={reset}><ParasolIcon name="lucide:rotate-ccw" />Reset all</Button>
				</div>
			</div>
		{/if}
	</section>
{/if}

<style>
	.lab-panel {
		position: absolute;
		right: 0;
		bottom: calc(100% + var(--parasol-space-2));
		display: flex;
		flex-direction: column;
		width: 25rem;
		max-width: calc(100vw - 2rem);
		max-height: min(40rem, calc(100vh - 6rem));
		overflow: hidden;
		border: 1px solid var(--parasol-edge-hair);
		border-radius: var(--radius-lg);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-menu-shadow);
		text-align: left;
	}
	.lab-head {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		gap: var(--parasol-space-1);
		padding: var(--parasol-space-1) var(--parasol-space-1) var(--parasol-space-1) var(--parasol-space-3);
	}
	.lab-panel:not([data-folded]) .lab-head {
		border-bottom: 1px solid var(--parasol-edge-hair);
	}
	.lab-head h2 {
		flex: 1;
		margin: 0;
		font-size: var(--parasol-font-size-13);
		font-weight: 600;
	}
	.lab-body {
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 0 var(--parasol-space-3) var(--parasol-space-3);
	}
	.lab-body h3 {
		margin: var(--parasol-space-4) 0 var(--parasol-space-1);
		font-size: var(--parasol-font-size-12);
		font-weight: 600;
		color: var(--muted-foreground);
	}
	.lab-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-1) var(--parasol-space-2);
		min-height: var(--parasol-space-8);
		font-size: var(--parasol-font-size-13);
	}
	.lab-label {
		min-width: 0;
	}
	.lab-row-select {
		flex-wrap: nowrap;
	}
	.lab-row-select .lab-label {
		flex: 1 1 auto;
	}
	.lab-row :global(.lab-select) {
		flex-shrink: 0;
	}
	.lab-note {
		flex-basis: 100%;
		margin: calc(-1 * var(--parasol-space-1)) 0 var(--parasol-space-1);
		font-size: var(--parasol-font-size-12);
		color: var(--muted-foreground);
	}
	.lab-foot {
		display: flex;
		justify-content: flex-end;
		margin-top: var(--parasol-space-4);
	}
	.lab-sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
