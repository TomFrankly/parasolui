<!--
  The landing page's Command bar section: the kit's CommandPalette, open in the middle of its box
  over a drawn notes app, on a real ActionRegistry of a notes app's commands (commands.svelte.ts).
  Typing filters, ↑ ↓ and ↵ work, and Search Notes, Open Note…, Move to…, Go to Folder… and Set
  theme… open their pages (a theme pick restyles the whole page). A command only says what it did,
  in a line under the palette, and the palette stays open.

  Three states:
  - face: before anyone uses it, a drawn copy of the palette's first screen (Face.svelte). The kit's
    palette is a modal dialog: open, it takes focus, traps Tab and answers Escape anywhere on the
    page, which a section of a landing page must not do while someone only scrolls past. A press on
    the copy, or a key while it has focus, opens the real one in its place.
  - live: the real palette, drawn inside the box (`container`). A click outside the box puts the copy
    back; Escape (or ⌘K, or a click on the dimmed app) closes it.
  - closed: the app alone, with an "Open the command bar" button.
  Its keys (⌘K and the commands' shortcuts) work only while focus is inside the box.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import { CommandPalette, ShellTooltipHost } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { ShortcutKeys, isMacOs } from '@parasolui/ui/shortcut-keys'
	import { bindingKeys } from '@parasolui/ui/actions'
	import { paletteHue } from '../../demos/shared/palette-hues'
	import Backdrop from './Backdrop.svelte'
	import Face from './Face.svelte'
	import { CommandState, commandBar } from './commands.svelte'

	const PLACEHOLDER = 'Search commands and notes'
	/** How long a command's "Ran" line stays. */
	const SAID_MS = 2600
	/** Below this width (px) the drawn app shows its page alone. */
	const NARROW = 640

	let mode = $state<'face' | 'live' | 'closed'>('face')
	let open = $state(false)
	let at = $state<string | null>(null)
	let handed = $state<string | null>(null)
	let box = $state<HTMLDivElement | null>(null)
	let stage = $state<HTMLDivElement | null>(null)
	let face = $state<HTMLElement | null>(null)
	let reopen = $state<HTMLButtonElement | null>(null)
	let width = $state(0)

	const app = new CommandState()
	let said = $state('')
	let saidTimer = 0

	/** The last press or key was inside the box (else a close is someone leaving it). */
	let lastInside = false
	/** Where the last press outside the box landed. */
	let pressedOutside: Element | null = null
	/** The last press was on the dimmed app around the palette. */
	let onScrim = false
	/** The key being handled is Escape. */
	let escaping = false
	/** The palette closed for a command it is running: the command reopens it. */
	let awaitingRun = false
	let closeTimer = 0

	function ran(text: string) {
		said = text
		clearTimeout(saidTimer)
		saidTimer = window.setTimeout(() => (said = ''), SAID_MS)
		if (!awaitingRun) return
		// The kit closes the palette before it runs a command; this one keeps it open.
		awaitingRun = false
		clearTimeout(closeTimer)
		open = true
	}

	function engage(how: { at?: string; run?: string; query?: string } = {}) {
		mode = 'live'
		if (how.at) at = how.at
		if (how.query) handed = how.query
		open = true
		if (how.run) {
			const id = how.run
			void tick().then(() => commands.run(id))
		}
	}

	function close() {
		open = false
		mode = 'closed'
		void tick().then(() => reopen?.focus({ preventScroll: true }))
	}

	const commands = commandBar({
		state: app,
		ran,
		toggle: () => (mode === 'live' && open ? close() : engage()),
		openAt: (id) => engage({ at: id }),
	})

	/** The palette's own closes: Escape, a command it runs, a press outside it. */
	function setOpen(next: boolean) {
		if (next) return void (open = true)
		if (!open) return
		open = false
		clearTimeout(closeTimer)
		if (escaping || (lastInside && onScrim)) return close()
		if (!lastInside) return leave()
		// A row was chosen: its command reopens the palette in the next frame. If none does, closed.
		awaitingRun = true
		closeTimer = window.setTimeout(() => {
			if (!awaitingRun) return
			awaitingRun = false
			close()
		}, 150)
	}

	// workaround: the kit's palette traps focus until the click outside it has closed it, so the
	// control that was clicked loses the focus it got. Leaving puts the drawn palette back and gives
	// that control its focus again.
	function leave() {
		mode = 'face'
		const to = pressedOutside?.closest<HTMLElement>('a[href], button, input, select, textarea, [tabindex], [contenteditable]')
		void tick().then(() => {
			const now = document.activeElement
			if (to?.isConnected && (!now || now === document.body || box?.contains(now))) to.focus({ preventScroll: true })
		})
	}

	$effect(() => {
		const el = box
		if (!el) return
		const down = (e: PointerEvent) => {
			const t = e.target as Element | null
			lastInside = !!t && el.contains(t)
			pressedOutside = lastInside ? null : t
			onScrim = lastInside && !!t?.closest('.parasol-palette-scrim')
		}
		window.addEventListener('pointerdown', down, true)
		return () => {
			window.removeEventListener('pointerdown', down, true)
			clearTimeout(saidTimer)
			clearTimeout(closeTimer)
		}
	})

	function keyFirst(e: KeyboardEvent) {
		lastInside = true
		escaping = e.key === 'Escape'
		if (escaping) setTimeout(() => (escaping = false))
	}
	// Only keys pressed inside the box reach here, after the palette's own.
	function key(e: KeyboardEvent) {
		commands.handleKey(e)
	}

	const mac = isMacOs()
	const narrow = $derived(width > 0 && width < NARROW)
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="cmd-section" data-section="command" bind:this={box} bind:clientWidth={width} onkeydowncapture={keyFirst} onkeydown={key}>
	<Backdrop sidebar={app.sidebar} headings={app.headings} focus={app.focus} {narrow} />
	<div class="cmd-stage" bind:this={stage}>
		{#if stage}
			<CommandPalette container={stage} bind:open={() => open, setOpen} bind:at bind:query={handed} actions={commands} hues={paletteHue} placeholder={PLACEHOLDER} label="Command bar" />
		{/if}
		{#if mode === 'face'}
			<Face actions={commands} hues={paletteHue} placeholder={PLACEHOLDER} bind:face onengage={engage} />
		{:else if mode === 'closed'}
			<div class="cmd-closed">
				<Button variant="outline" bind:ref={reopen} onclick={() => engage()}>
					<ParasolIcon name="lucide:command" />
					Open the command bar
					<ShortcutKeys keys={bindingKeys('Mod+K', mac)} />
				</Button>
			</div>
		{/if}
	</div>
	<p class="cmd-said" role="status">
		{#if said}<span class="cmd-said-pill"><ParasolIcon name="lucide:check" />{said}</span>{/if}
	</p>
	<ShellTooltipHost root={box} />
</div>

<style>
	.cmd-section {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		color: var(--foreground);
		isolation: isolate;
	}
	/* The palette's container: it and its scrim are drawn in here, not over the page. */
	.cmd-stage {
		position: absolute;
		inset: 0;
		z-index: 0;
		overflow: hidden;
		/* The palette, real or drawn: one fixed height, in the middle of the box, so it never moves
		   while the results change (the kit's sits near the top and shrinks to its rows). */
		& :global(.parasol-palette[data-contained]) {
			top: 50%;
			height: calc(100% - 2 * var(--parasol-space-12));
			max-height: none;
			translate: 0 -50%;
			animation: none;
		}
		/* The real palette replaces the drawn one in place: no fade or zoom between them. */
		& :global(.parasol-palette-scrim[data-contained]) {
			animation: none;
		}
		/* A page with previews keeps the palette's height, not the kit's taller minimum. */
		& :global(.parasol-palette-body[data-previews]) {
			min-height: 0;
		}
	}
	.cmd-closed {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
	}
	/* What a command did, in the room under the palette. */
	.cmd-said {
		position: absolute;
		left: 0;
		right: 0;
		bottom: var(--parasol-space-2-5);
		z-index: 1;
		display: flex;
		justify-content: center;
		margin: 0;
		pointer-events: none;
	}
	.cmd-said-pill {
		display: inline-flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		max-width: calc(100% - 2 * var(--parasol-space-4));
		height: var(--parasol-space-7);
		padding: 0 var(--parasol-space-3);
		border-radius: var(--parasol-radius-full);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-dialog-shadow);
		font-size: var(--parasol-type-caption);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		& :global(svg) {
			flex: none;
			width: var(--parasol-space-3-5);
			height: var(--parasol-space-3-5);
			color: var(--success-text);
		}
	}
</style>
