<!--
  DetailPanel in a framed box: step through three items, turn loading on, give it a Back button.
  The hero is a Media with `lightbox`: a double-click opens it large (rule 96). There are no image
  files here, so each mug's picture is a small SVG drawn from its hue when the page loads.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { DetailFields, DetailPanel, DetailSection, Prose, shellTooltip, type DetailField } from '@parasolui/ui/desktop'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { formatOf } from '@parasolui/ui/text'
	import { Media } from '@parasolui/ui/media'
	import { MeterList, type MeterItem } from '@parasolui/ui/meter'
	import { Switch } from '@parasolui/ui/switch'
	import { Tag } from '@parasolui/ui/tag'
	import type { Hue } from '@parasolui/tokens/hues'

	type Mug = { name: string; maker: string; kind: string; hue: Hue; about: string; fields: DetailField[]; stats: MeterItem[] }
	const MUGS: Mug[] = [
		{
			name: 'Mocha',
			maker: 'Kiln & Co.',
			kind: 'Stoneware',
			hue: 'brown',
			about: 'A ceramic mug with a wide handle. It keeps a drink warm for about an hour.',
			fields: [
				{ label: 'Holds', value: '350 ml' },
				{ label: 'Glaze', value: 'matte-brown', slug: true },
				{ label: 'Dishwasher' },
			],
			stats: [
				{ key: 'warmth', label: 'Warmth', value: 82 },
				{ key: 'weight', label: 'Weight', value: 46 },
			],
		},
		{
			name: 'Teacup',
			maker: 'Fine Bone Ltd.',
			kind: 'Porcelain',
			hue: 'sky',
			about: 'A thin cup on a saucer. It cools fast, so it is for short breaks.',
			fields: [
				{ label: 'Holds', value: '180 ml' },
				{ label: 'Glaze', value: 'gloss-white', slug: true },
				{ label: 'Dishwasher', value: 'No' },
			],
			stats: [
				{ key: 'warmth', label: 'Warmth', value: 31 },
				{ key: 'weight', label: 'Weight', value: 18 },
			],
		},
		{
			name: 'Tumbler',
			maker: 'Steelworks',
			kind: 'Steel',
			hue: 'slate',
			about: 'A double-walled steel cup with a lid. It goes in a bag without spilling.',
			fields: [
				{ label: 'Holds', value: '470 ml' },
				{ label: 'Glaze', value: 'brushed-steel', slug: true },
				{ label: 'Dishwasher', value: 'Yes' },
			],
			stats: [
				{ key: 'warmth', label: 'Warmth', value: 96 },
				{ key: 'weight', label: 'Weight', value: 64 },
			],
		},
	]

	let at = $state(0)
	let loading = $state(false)
	let stacked = $state(false)
	let pinned = $state(false)
	let panel = $state<ReturnType<typeof DetailPanel> | null>(null)
	const mug = $derived(MUGS[at])

	/** The hero: a band in the mug's hue, as an SVG (a lightbox needs a picture, not a CSS fill). */
	let probe = $state<HTMLElement | null>(null)
	const heroSrc = $derived.by(() => {
		if (!probe) return null
		const el = probe
		const color = (token: string) => ((el.style.color = `var(${token})`), getComputedStyle(el).color)
		const [tint, solid] = [color(`--parasol-hue-${mug.hue}-tint`), color(`--parasol-hue-${mug.hue}`)]
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 40"><defs><linearGradient id="g" x2="1" y2=".4"><stop stop-color="${tint}"/><stop offset="1" stop-color="${solid}"/></linearGradient></defs><rect width="160" height="40" fill="url(#g)"/></svg>`
		return `data:image/svg+xml,${encodeURIComponent(svg)}`
	})

	function step(by: number) {
		at += by
		panel?.scrollToTop()
	}
</script>

<span bind:this={probe} hidden></span>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
		<label class="flex items-center gap-2 pointer-coarse:min-h-(--parasol-finger)"><Switch bind:checked={loading} />Loading</label>
		<label class="flex items-center gap-2 pointer-coarse:min-h-(--parasol-finger)"><Switch bind:checked={stacked} />Back button (a phone)</label>
	</div>

	<div class="border-border flex h-80 overflow-hidden rounded-lg border">
		<DetailPanel
			bind:this={panel}
			title={mug.name}
			subtitle={mug.maker}
			position={formatOf(at + 1, MUGS.length)}
			onprev={at > 0 ? () => step(-1) : undefined}
			onnext={at < MUGS.length - 1 ? () => step(1) : undefined}
			onback={stacked ? () => (stacked = false) : undefined}
			backLabel="Mugs"
			{loading}
			compact
		>
			{#snippet actions()}
				<Button size="icon-sm" variant="ghost" aria-label={pinned ? 'Unpin' : 'Pin'} aria-pressed={pinned} {@attach shellTooltip(pinned ? 'Unpin' : 'Pin')} onclick={() => (pinned = !pinned)}>
					<ParasolIcon name={pinned ? 'lucide:pin-off' : 'lucide:pin'} class="size-4" />
				</Button>
			{/snippet}
			{#snippet hero()}
				<Media src={heroSrc} alt="{mug.name}, in its glaze" ratio="4 / 1" radius="lg" bleed fit="cover" eager lightbox />
			{/snippet}
			{#snippet meta()}<Tag hue={mug.hue} label={mug.kind} />{/snippet}

			<DetailSection title="About"><Prose>{mug.about}</Prose></DetailSection>
			<DetailFields fields={mug.fields} title="Properties" />
			<DetailSection title="Scores"><MeterList items={mug.stats} graded label="Scores" /></DetailSection>
		</DetailPanel>
	</div>

	<p class="text-label text-muted-foreground">Step with ‹ and ›. Turn on Loading: the bar stays, the title and body become a skeleton. With a Back button the steps move to the end of the bar.</p>
</div>
