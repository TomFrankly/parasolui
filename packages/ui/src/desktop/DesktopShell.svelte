<!--
  A full-window app at desktop density: the sidebar, then the main area, filling its
  parent, or with `fill="window"` the whole window, whatever its parents' heights (a page's root). It puts `.parasol-desktop` on itself, so everything inside reads the desktop sizes of
  @parasolui/tokens (--parasol-control-h-*, --parasol-row-h, --parasol-inset, --parasol-gutter, --parasol-type-*), and the
  kit's buttons and menus follow (kit.css).

  Tooltips: `{@attach shellTooltip(…)}` (shellTooltip.svelte.ts), drawn by the ShellTooltipHost here;
  never a native `title` (design rule 23).

  Kit menus, dialogs, tooltips and toasts portal into a layer inside the shell
  (setShadcnPortalTarget), so they get the density and the theme too, and a look="surface"
  dialog sits on the window. Put a Toaster in `overlay`: it sits at the bottom of the window.

  With `fill="window"` the shell owns the page (rule 95): it locks the document while it's mounted,
  so the page itself never scrolls, scrolls sideways or rubber-bands (pull to refresh, swipe back);
  only panes inside it scroll. No app has to remember the root CSS.

  `titleBar`, for an app in its own window with no system title bar (Electron's
  `titleBarStyle: 'hiddenInset'`, Tauri's overlay title bar): a strip across the top that drags the
  window (`app-region: drag`; its buttons and fields still click), room at its start for the
  window's traffic lights (`trafficLights`, on by default), and, as a snippet, what sits in its
  middle (the document's name). The sidebar runs up behind it, as in Finder and Notes. While the
  window doesn't have focus the bar's text and the sidebar's icons go grey, as macOS dims them.

  Landmarks: the main area is the page's main landmark (`role="main"`), unless what's in it
  brings its own `<main>`; the Sidebar is a `<nav>`. The first Tab stop is a "Skip to content" link,
  shown only while it has focus, that moves focus to the main landmark, so a keyboard skips the
  sidebar's rows in one key (`skipLink={false}` for an app that draws its own). It never takes a Tab
  from anything else: when a page has already parked focus inside the main area (PageShell does),
  Tab goes on from there, which is past the sidebar already. While a popup is open the layer it
  sits in is a region named "Popups", so menus and lists are inside a landmark too (axe `region`);
  with nothing open it is no landmark at all. A shell inside another adds none of these.

  `embedded`, for an app shown inside a larger page (a demo on a landing page) that has its own
  `<main>`: the main area is no landmark, there is no skip link, and the parts inside keep nothing
  in localStorage (a Sidebar's width, a DockPane's size) unless the app passes `remember`.

  Not for the popup: these components are laid out in screen pixels and never sit inside the
  popup's scaled card (CLAUDE.md, popup scale).
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import type { HTMLAttributes } from 'svelte/elements'
	import { installFocusFit } from '../focus-fit'
	import { setPopupBoundary, setShadcnPortalTarget } from '../portal'
	import ShellTooltipHost from './ShellTooltipHost.svelte'
	import { getContext, setContext } from 'svelte'
	import { provideSidebarLink } from './sidebar-link.svelte'
	import { provideShellRemember, shellRemembers } from './shell-remember'

	let {
		sidebar,
		children,
		overlay,
		fill = 'parent',
		titleBar = false,
		trafficLights = true,
		skipLink = true,
		embedded = false,
		remember,
		class: className = '',
		...rest
	}: HTMLAttributes<HTMLDivElement> & {
		/** A Sidebar, at the window's start edge. */
		sidebar?: Snippet
		/** The window's content beside the sidebar: a MasterDetail, a page. */
		children?: Snippet
		/** What sits over the window: a Toaster. */
		overlay?: Snippet
		/** `parent` fills the element it's in (it needs a height); `window` is fixed to the window. */
		fill?: 'parent' | 'window'
		/** A title bar strip that drags the window: `true`, or what sits in its middle. */
		titleBar?: boolean | Snippet
		/** Room at the title bar's start for the window's own buttons (macOS's traffic lights). */
		trafficLights?: boolean
		/** The "Skip to content" link, the first Tab stop. Off for an app that draws its own. */
		skipLink?: boolean
		/** Inside a larger page with its own main landmark: no main role, no skip link, nothing kept in localStorage unless `remember`. */
		embedded?: boolean
		/** Let the parts inside keep their layout in localStorage under their `id` (default: true, false when `embedded`). */
		remember?: boolean
	} = $props()
	const uid = $props.id()
	const mainId = `parasol-main-${uid}`

	// The window's focus, for the title bar's dimmed look while another window is in front.
	let inactive = $state(false)
	$effect(() => {
		if (!titleBar) return
		const update = () => (inactive = !document.hasFocus())
		update()
		window.addEventListener('focus', update)
		window.addEventListener('blur', update)
		return () => {
			window.removeEventListener('focus', update)
			window.removeEventListener('blur', update)
			inactive = false
		}
	})

	// A hidden Sidebar's button shows in the main area's header (SidebarToggle) through this.
	const link = provideSidebarLink()
	// A shell inside another (a catalog example) leaves tooltips to the outer one's host, which
	// already draws every tip inside it: two hosts would draw each tip twice.
	const NESTED = 'parasol-desktop-shell-host'
	const nested = !!getContext(NESTED)
	setContext(NESTED, true)
	const outerRemembers = shellRemembers()
	provideShellRemember(() => remember ?? (!embedded && outerRemembers()))

	let layer = $state<HTMLElement | null>(null)
	let shell = $state<HTMLElement | null>(null)
	let area = $state<HTMLElement | null>(null)
	setShadcnPortalTarget(() => layer)
	setPopupBoundary(() => shell)

	// The main landmark: the area, unless the app put its own <main> (or role="main") in it, since a
	// page has one main and it isn't nested in another (axe landmark-no-duplicate-main).
	let ownMain = $state(false)
	$effect(() => (area && !nested && !embedded ? watchOwnMain(area) : undefined))
	function watchOwnMain(el: HTMLElement) {
		let frame = 0
		const check = () => {
			frame = 0
			ownMain = !!el.querySelector('main, [role="main"]')
		}
		check()
		const changed = new MutationObserver(() => (frame ||= requestAnimationFrame(check)))
		changed.observe(el, { childList: true, subtree: true })
		return () => {
			changed.disconnect()
			cancelAnimationFrame(frame)
		}
	}

	// The popup layer is a landmark only while something is open in it (axe `region`).
	let layerUsed = $state(false)
	$effect(() => (layer && !nested ? watchLayer(layer) : undefined))
	// A closed card dialog leaves its empty box here, so "something open" is content, not a child.
	function watchLayer(el: HTMLElement) {
		let frame = 0
		const check = () => {
			frame = 0
			layerUsed = !!el.querySelector('[role]') || !!el.textContent?.trim()
		}
		check()
		const changed = new MutationObserver(() => (frame ||= requestAnimationFrame(check)))
		changed.observe(el, { childList: true, subtree: true })
		return () => {
			changed.disconnect()
			cancelAnimationFrame(frame)
		}
	}

	/** The skip link: focus to the main landmark, without changing the address (a hash router reads it). */
	function skip(e: MouseEvent) {
		e.preventDefault()
		const target = (ownMain && area?.querySelector<HTMLElement>('main, [role="main"]')) || area
		if (!target) return
		// It takes focus only to move the Tab order on; the controls inside show their own ring.
		const added = !target.hasAttribute('tabindex')
		if (added) target.setAttribute('tabindex', '-1')
		const parked = !target.hasAttribute('data-focus-park')
		if (parked) target.setAttribute('data-focus-park', '')
		target.addEventListener(
			'blur',
			() => {
				if (added) target.removeAttribute('tabindex')
				if (parked) target.removeAttribute('data-focus-park')
			},
			{ once: true },
		)
		target.focus({ preventScroll: true })
	}
	// The ring follows the keyboard on text fields and is never cut off by a clipping pane (rule 24).
	$effect(() => installFocusFit())
	// Rule 95: a whole-window app's page never scrolls or bounces; its panes do.
	$effect(() => (fill === 'window' ? lockRoot() : undefined))

	/** Lock html and body for as long as the shell fills the window; give back what was there after. */
	function lockRoot() {
		const LOCK = { overflow: 'hidden', 'overscroll-behavior': 'none', height: '100%' }
		const els = [document.documentElement, document.body]
		const was = els.map((el) => Object.keys(LOCK).map((p) => el.style.getPropertyValue(p)))
		for (const el of els) for (const [p, v] of Object.entries(LOCK)) el.style.setProperty(p, v)
		return () =>
			els.forEach((el, i) =>
				Object.keys(LOCK).forEach((p, j) => {
					if (was[i][j]) el.style.setProperty(p, was[i][j])
					else el.style.removeProperty(p)
				}),
			)
	}
</script>

<div class="parasol-desktop parasol-desktop-shell {className}" data-parasol-desktop-shell data-fill={fill} data-title-bar={titleBar ? '' : undefined} data-inactive={inactive || undefined} bind:this={shell} {...rest}>
	{#if skipLink && !nested && !embedded}<a class="parasol-skip-link" href="#{mainId}" data-traffic-lights={(titleBar && trafficLights) || undefined} onclick={skip}>Skip to content</a>{/if}
	{#if sidebar}{@render sidebar()}{/if}
	<div class="parasol-desktop-main" id={nested ? undefined : mainId} role={nested || embedded || ownMain ? undefined : 'main'} bind:this={area}>
		{@render children?.()}
	</div>
	{#if titleBar}
		<div class="parasol-titlebar" data-traffic-lights={trafficLights || undefined}>
			{#if typeof titleBar === 'function'}<div class="parasol-titlebar-content">{@render titleBar()}</div>{/if}
		</div>
	{/if}
	{#if link.mode === 'hidden' && link.flyout}
		<!-- The window's start edge: pointing at it flies the hidden sidebar out over the page. -->
		<div class="parasol-sidebar-edge" aria-hidden="true" onpointerenter={() => link.peek(true)} onpointerleave={() => link.peek(false)}></div>
	{/if}
	{#if overlay}{@render overlay()}{/if}
	<div class="parasol-desktop-layer" role={layerUsed ? 'region' : undefined} aria-label={layerUsed ? 'Popups' : undefined} bind:this={layer}></div>
	{#if !nested}<ShellTooltipHost root={shell} />{/if}
</div>

<style>
	.parasol-desktop-shell {
		position: relative;
		display: flex;
		width: 100%;
		height: 100%;
		min-height: 0;
		overflow: hidden;
		background: var(--background);
		color: var(--foreground);
		font-size: var(--parasol-type-body);
		line-height: 1.45;
	}
	.parasol-desktop-shell[data-fill='window'] {
		position: fixed;
		inset: 0;
		width: auto;
		height: auto;
	}
	.parasol-desktop-main {
		position: relative;
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	/* The title bar: a row across the top; the sidebar runs up behind it, the main area starts under it. */
	.parasol-desktop-shell[data-title-bar] {
		--parasol-title-bar-h: 2.5rem;
		--parasol-traffic-lights-w: 5rem;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-rows: var(--parasol-title-bar-h) minmax(0, 1fr);
	}
	.parasol-desktop-shell[data-title-bar] > :global(.parasol-sidebar) {
		grid-column: 1;
		grid-row: 1 / -1;
		padding-top: var(--parasol-title-bar-h);
	}
	/* Flown out, it already starts under the bar. */
	.parasol-desktop-shell[data-title-bar] > :global(.parasol-sidebar[data-peek]) {
		padding-top: 0;
	}
	.parasol-desktop-shell[data-title-bar] > .parasol-desktop-main {
		grid-column: 2;
		grid-row: 2;
	}
	.parasol-titlebar {
		grid-column: 1 / -1;
		grid-row: 1;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 0;
		padding-inline: var(--parasol-inset);
		-webkit-app-region: drag;
		user-select: none;
	}
	.parasol-titlebar[data-traffic-lights] {
		padding-inline-start: var(--parasol-traffic-lights-w);
	}
	/* What's in the bar still takes clicks. */
	.parasol-titlebar :global(:is(button, a, input, select, textarea, [role='button'], [tabindex])) {
		-webkit-app-region: no-drag;
	}
	.parasol-titlebar-content {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		font-size: var(--parasol-type-body);
		font-weight: 600;
		color: var(--foreground-strong);
		transition: color var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	/* Another window has focus: the bar's text and the sidebar's icons go grey, as macOS dims them. */
	.parasol-desktop-shell[data-inactive] .parasol-titlebar-content {
		color: var(--muted-foreground);
	}
	.parasol-desktop-shell[data-inactive] > :global(.parasol-sidebar svg) {
		filter: grayscale(1);
		opacity: 0.7;
	}
	/* A strip at the window's start edge, over the main area, for the hidden sidebar's parasol-out. */
	.parasol-sidebar-edge {
		position: absolute;
		inset-block: var(--parasol-title-bar-h, 0px) 0;
		inset-inline-start: 0;
		width: 6px;
		z-index: 19;
	}
	/* The skip link: out of sight until a Tab reaches it, then at the window's top start corner. */
	.parasol-skip-link {
		position: absolute;
		top: var(--parasol-space-2);
		inset-inline-start: var(--parasol-space-2);
		z-index: 60;
		padding: var(--parasol-space-1-5) var(--parasol-space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-dialog-shadow, none);
		font-size: var(--parasol-type-body);
		text-decoration: none;
		white-space: nowrap;
	}
	.parasol-skip-link:not(:focus) {
		clip-path: inset(50%);
		width: 1px;
		height: 1px;
		padding: 0;
		border: 0;
		overflow: hidden;
	}
	/* Past the window's traffic lights in a title bar. */
	.parasol-skip-link[data-traffic-lights] {
		inset-inline-start: calc(var(--parasol-traffic-lights-w) + var(--parasol-space-2));
	}
	/* Holds portaled kit content; it takes no room and no clicks of its own. */
	.parasol-desktop-layer {
		position: absolute;
		inset: 0 auto auto 0;
		width: 0;
		height: 0;
	}
</style>
