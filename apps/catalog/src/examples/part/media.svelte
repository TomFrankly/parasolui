<!--
  Media: a hero and a row of thumbnails. There are no image files here, so the picture is a small
  SVG built when the page loads from the theme's own hue colours; the failed one has a src that
  can't be decoded.
-->
<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { Media } from '@parasolui/ui/media'
	import { Switch } from '@parasolui/ui/switch'
	import type { Hue } from '@parasolui/tokens/hues'

	/** A data URL no browser can decode: Media hears the error and shows its fallback. */
	const BROKEN = 'data:image/png;base64,AAAA'

	let probe = $state<HTMLElement | null>(null)
	let hill = $state<string | null>(null)
	let face = $state<string | null>(null)

	/** A token's colour as the browser resolves it, to write into the SVG. */
	function resolve(el: HTMLElement, token: string): string {
		el.style.color = `var(${token})`
		return getComputedStyle(el).color
	}
	const url = (svg: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${svg}</svg>`)}`

	function draw(el: HTMLElement, hue: Hue) {
		const solid = resolve(el, `--parasol-hue-${hue}`)
		const text = resolve(el, `--parasol-hue-${hue}-text`)
		const sun = resolve(el, '--parasol-hue-amber')
		hill = url(`<circle cx="46" cy="18" r="8" fill="${sun}"/><path d="M0 64 22 30 36 48 46 38 64 58V64Z" fill="${solid}"/><path d="M0 64 14 50 30 64Z" fill="${text}"/>`)
		face = url(`<circle cx="32" cy="24" r="12" fill="${solid}"/><path d="M8 64a24 22 0 0 1 48 0Z" fill="${solid}"/>`)
	}
	$effect(() => {
		if (probe) draw(probe, 'teal')
	})

	const KINDS = [
		{ value: 'art', label: 'Inset' },
		{ value: 'photo', label: 'Bleed' },
	]
	let kind = $state('art')
	let broken = $state(false)
	const src = $derived(broken ? BROKEN : hill)
</script>

<span bind:this={probe} hidden></span>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
		<label class="flex items-center gap-2 text-label">Image
			<Select.Root type="single" bind:value={kind}>
				<Select.Trigger size="sm" aria-label="How the image sits in the frame">{KINDS.find((o) => o.value === kind)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each KINDS as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
				</Select.Content>
			</Select.Root>
		</label>
		<label class="flex items-center gap-2"><Switch bind:checked={broken} />Break the link</label>
	</div>

	<Media {src} alt="A hill under the sun" hue="teal" ratio="16 / 9" maxHeight="9rem" radius="lg" bleed={kind === 'photo'} fit={kind === 'photo' ? 'cover' : 'contain'} eager lightbox />

	<div class="flex flex-wrap items-end gap-4">
		<div class="cell"><Media src={broken ? BROKEN : face} alt="" size="2.5rem" radius="full" hue="teal" bleed fit="cover" /><span>Avatar</span></div>
		<div class="cell"><Media {src} alt="" size="3.5rem" hue="teal" /><span>Thumbnail</span></div>
		<div class="cell"><Media src={BROKEN} alt="" size="3.5rem" /><span>Failed</span></div>
		<div class="cell"><Media src={null} alt="" size="2.5rem" radius="full" fallback="lucide:user" /><span>No src</span></div>
	</div>

	<p class="text-label text-muted-foreground">Switch between Inset and Bleed and watch the hero’s edges. Break the link: each frame keeps its size and shows the fallback icon. Double-click the hero to open it large; the thumbnails stand for a row, so they don’t.</p>
</div>

<style>
	.cell {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--parasol-space-1);
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
</style>
