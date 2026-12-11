<!-- EditorFontPicker and the page's text settings (writingSetting.text): pick a font, a size, a line spacing and a weight, and the sample page below takes them through the same CSS variables PageShell sets. Text width is shown as the sample's column. -->
<script lang="ts">
	import { drawGaps } from '@parasolui/editor'
	import * as Select from '@parasolui/ui/select'
	import { EditorFontPicker, TEXT_SIZES, TEXT_WEIGHTS, TEXT_WIDTHS, columnVars, editorTextVars, styleText, textWidthLabel, writingSetting, type TextWidth } from '@parasolui/ui/writing'

	const tx = writingSetting.text
	const widthKey = (w: TextWidth) => (w === null ? 'default' : String(w))
	const widthOf = (k: string): TextWidth => (k === 'default' ? null : k === 'full' ? 'full' : Number(k))
	const SPACINGS = [null, 1.3, 1.5, 1.65, 1.8, 2, 2.2]
	const style = $derived(styleText({ ...columnVars(tx.width, false), ...editorTextVars(tx) }))
</script>

<div class="flex flex-col gap-4">
	<div class="flex flex-wrap items-center gap-2">
		<EditorFontPicker bind:value={tx.font} data-testid="example-font" />
		<Select.Root type="single" value={String(tx.size)} onValueChange={(k) => k && (tx.size = Number(k))}>
			<Select.Trigger size="sm" aria-label="Text size" data-testid="example-size">{tx.size} px</Select.Trigger>
			<Select.Content>{#each TEXT_SIZES as s (s)}<Select.Item value={String(s)} label="{s} px" />{/each}</Select.Content>
		</Select.Root>
		<Select.Root type="single" value={tx.lineHeight === null ? 'default' : String(tx.lineHeight)} onValueChange={(k) => k && (tx.lineHeight = k === 'default' ? null : Number(k))}>
			<Select.Trigger size="sm" aria-label="Line spacing">{tx.lineHeight === null ? 'Default spacing' : tx.lineHeight.toFixed(2)}</Select.Trigger>
			<Select.Content>{#each SPACINGS as n (String(n))}<Select.Item value={n === null ? 'default' : String(n)} label={n === null ? 'Default' : n.toFixed(2)} />{/each}</Select.Content>
		</Select.Root>
		<Select.Root type="single" value={String(tx.weight)} onValueChange={(k) => k && (tx.weight = Number(k))}>
			<Select.Trigger size="sm" aria-label="Weight">{TEXT_WEIGHTS.find((o) => o.value === tx.weight)?.label}</Select.Trigger>
			<Select.Content>{#each TEXT_WEIGHTS as o (o.value)}<Select.Item value={String(o.value)} label={o.label} />{/each}</Select.Content>
		</Select.Root>
		<Select.Root type="single" value={widthKey(tx.width)} onValueChange={(k) => k && (tx.width = widthOf(k))}>
			<Select.Trigger size="sm" aria-label="Text width">{textWidthLabel(tx.width)}</Select.Trigger>
			<Select.Content>{#each TEXT_WIDTHS as o (widthKey(o.value))}<Select.Item value={widthKey(o.value)} label={o.label} />{/each}</Select.Content>
		</Select.Root>
	</div>
	<div class="example-page rounded-lg border" {style} data-testid="example-text-page">
		<div class="example-column">
			<!-- The gap classes the editor draws (the text under a heading sits closer), drawn on markup made by hand. -->
			<div class="pm-doc" {@attach drawGaps}>
				<h2>Loomings</h2>
				<p>Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world.</p>
				<p>It is a way I have of driving off the spleen and regulating the circulation.</p>
			</div>
		</div>
	</div>
</div>

<style>
	.example-page {
		--dv-column-pad: var(--parasol-space-6);
		container-type: inline-size;
	}
	.example-column {
		max-width: var(--dv-column-max, calc(var(--parasol-space-12) * 15));
		margin-inline: auto;
		padding: var(--parasol-space-4) var(--dv-column-pad);
	}
</style>
