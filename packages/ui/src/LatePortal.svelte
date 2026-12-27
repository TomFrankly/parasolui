<!--
  The portal of the kit's own contents (menus, popovers, selects, tooltips, dialogs): Bits UI's
  Portal, but with nothing drawn until `drawn`, and only its place kept. Bits mounts a Svelte app for
  each closed menu as the page loads, and every element drawn after that is told of once for each: a
  table with a menu in each column header had 30 of them before anyone opened one. Popups at one level are
  stacked by where they are in the layer, so the place is taken at the start, whatever opens first.
-->
<script lang="ts">
	import { getAllContexts, mount, unmount, untrack, type Snippet } from 'svelte'
	import { bitsPortalTo } from './bits-root'
	import LatePortalContent from './LatePortalContent.svelte'
	import { parasolPortalTo } from './portal'

	let {
		to,
		disabled = false,
		drawn = true,
		holder,
		children,
	}: {
		/** Where it goes (portal.ts decides when it isn't given). */
		to?: Element | string
		/** Drawn where it's written instead. */
		disabled?: boolean
		/** Whether there's anything to draw. Once drawn it stays: Bits UI takes a closed popup's contents away itself, after its animation. */
		drawn?: boolean
		/** The place kept is an empty box with this `data-slot`, for what has to be found before it's drawn (modalRoom.ts). */
		holder?: string
		children?: Snippet
	} = $props()

	const kitTo = parasolPortalTo(() => to)
	const context = getAllContexts<Map<unknown, unknown>>()
	const bitsTo = bitsPortalTo(context)
	const target = $derived.by(() => {
		if (disabled || typeof document === 'undefined') return null
		const at = kitTo() ?? bitsTo()
		const el = typeof at === 'string' ? document.querySelector(at) : at
		if (import.meta.env?.DEV && !el) throw new Error(`Nothing to portal into: no element matches "${at}".`)
		return el
	})

	/** It has been drawn. One that closed before that is not: Bits UI would never take it away. */
	let was = false
	const show = $derived(drawn || was)
	$effect.pre(() => {
		if (disabled && show) was = true
	})

	/** The place it has among the popups at its level. */
	function hold() {
		if (!holder || show) return document.createTextNode('')
		const box = document.createElement('div')
		box.dataset.slot = holder
		box.hidden = true
		return box
	}

	$effect(() => {
		const layer = target
		if (!layer) return
		const place = layer.appendChild(untrack(hold))
		$effect(() => {
			if (!show) return
			was = true
			if (place instanceof HTMLElement) delete place.dataset.slot
			const app = untrack(() => mount(LatePortalContent, { target: layer, anchor: place, props: { children }, context }))
			return () => void unmount(app)
		})
		return () => place.remove()
	})
</script>

{#if disabled}
	{#if show}{@render children?.()}{:else if holder}<div data-slot={holder} hidden></div>{/if}
{/if}
