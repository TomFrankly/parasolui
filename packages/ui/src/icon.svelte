<!--
  Icons for shadcn components. Upstream shadcn-svelte imports @lucide/svelte; the kit draws
  every icon through here, by Iconify name, so an app can ship its icons with it.
  The app supplies the set (icons.ts): `#app-icons` loads its icon data (an extension can alias
  it to its own icon module, so the popup never fetches one), and its names type `name` (IconName). A name that arrives as data (a flow's icon,
  a plugin's, a user's pick, a tabler: name) is a plain string, so it can't be checked by `tsc`;
  the extension's app-icons.test.ts fails on any quoted 'lucide:*' name missing from its bundle.
  Iconify's width, height, color and style pass through to the <svg>.
  Brand marks (simple-icons:) fill their whole 24 box, while Lucide strokes keep a 2px margin, so
  a brand mark beside Lucide icons looks too big: it is drawn at 85% to match their weight.
-->
<script lang="ts" module>
	import { buildIcon, getIcon } from '@iconify/svelte'

	/** A bundled icon as ParasolIcon's own <svg> draws it: Iconify's classes, size, viewBox and body. */
	type BuiltIcon = { classes: string; width: string; height: string; viewBox: string; body: string }

	const built = new Map<string, BuiltIcon>()

	/**
	 * The icon `name` ready to draw, once its data is loaded (bundled with the app, or fetched
	 * earlier), else null and ParasolIcon leaves it to Iconify's component, which fetches it. Built once
	 * per name. An icon whose body has ids (a gradient, a mask) or xlink references is left to
	 * Iconify too, which makes the ids unique per copy and adds the xlink namespace.
	 */
	function builtIcon(name: string): BuiltIcon | null {
		const hit = built.get(name)
		if (hit) return hit
		const data = getIcon(name)
		if (!data || data.body.includes('id=') || data.body.includes('xlink:')) return null
		const out = buildIcon(data)
		const prefix = name.includes(':') ? name.slice(0, name.indexOf(':')) : ''
		const icon: BuiltIcon = {
			classes: prefix ? `iconify iconify--${prefix}` : 'iconify',
			width: String(out.attributes.width),
			height: String(out.attributes.height),
			viewBox: out.attributes.viewBox,
			body: out.body,
		}
		built.set(name, icon)
		return icon
	}
</script>

<script lang="ts">
	import Icon from '@iconify/svelte'
	import '#app-icons'
	import type { IconName } from './icons'

	let {
		name,
		class: className = '',
		label,
		...rest
	}: {
		name: IconName | (string & {})
		class?: string
		/**
		 * What the icon stands for, when nothing beside it says so: a screen reader reads it as an
		 * image with this name (role="img", aria-label). Without it the icon is hidden from them.
		 */
		label?: string
		width?: string | number
		height?: string | number
		color?: string
		style?: string
		/** Passed to the <svg>, e.g. data-icon="inline-start" for Button padding. */
		[attr: `data-${string}` | `aria-${string}`]: string | undefined
	} = $props()

	const klass = $derived(name.startsWith('simple-icons:') ? `${className} parasol-brand-icon`.trim() : className)
	const fast = $derived(Object.keys(rest).length ? null : builtIcon(name))
</script>

<!--
  A bundled icon with nothing passed through is drawn here, as the same <svg> Iconify draws, with
  plain string attributes: Iconify's component re-spreads its attributes whenever a prop is read
  again (each one a getAttribute in Svelte), which a list redrawing its rows' type icons paid for
  per icon. Anything else (an icon still to fetch, width, style, data-*) goes to Iconify.
-->
{#if fast}
  <svg xmlns="http://www.w3.org/2000/svg" aria-hidden={label ? undefined : 'true'} aria-label={label} role="img" class={`${klass} ${fast.classes}`.trim()} width={fast.width} height={fast.height} viewBox={fast.viewBox}>{@html fast.body}</svg>
{:else}
  <Icon icon={name} class={klass} aria-hidden={label ? false : 'true'} aria-label={label} {...rest} />
{/if}

<style>
  :global(.parasol-brand-icon) {
    scale: 0.85;
  }
</style>
