<!-- Teleprompter: a page's text, large and scrolling, to read aloud. Space plays and pauses, ↑ and ↓ change the speed, Esc closes. Manual steps one chunk at a time (↑/↓), split by row, block, sentence or Smart; the colour and reading line are settings too. `content` is the page's element or plain text. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as Select from '@parasolui/ui/select'
	import { MODES, SPLITS, Teleprompter, TELEPROMPTER_DEFAULTS, type TeleprompterMode, type TeleprompterSplit } from '@parasolui/ui/teleprompter'

	let open = $state(false)
	let settings = $state({ ...TELEPROMPTER_DEFAULTS })
	let body = $state<HTMLElement>()
</script>

<div class="flex flex-col gap-3">
	<div bind:this={body} class="max-w-md">
		<h3 class="font-semibold">Loomings</h3>
		<p>Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world.</p>
		<p>It is a way I have of driving off the spleen and regulating the circulation. Whenever I find myself growing grim about the mouth, I account it high time to get to sea.</p>
		<blockquote><p>There now is your insular city of the Manhattoes.</p><p>Right and left, the streets take you waterward.</p></blockquote>
	</div>
	<div class="flex flex-wrap items-center gap-3">
		<Button variant="outline" onclick={() => (open = true)} data-testid="teleprompter-open">Teleprompter</Button>
		<Select.Root type="single" value={settings.mode} onValueChange={(v) => v && (settings.mode = v as TeleprompterMode)}>
			<Select.Trigger size="sm" aria-label="Scrolling" data-testid="teleprompter-mode">{MODES.find((m) => m.value === settings.mode)?.label}</Select.Trigger>
			<Select.Content>{#each MODES as m (m.value)}<Select.Item value={m.value} label={m.label} description={m.description} />{/each}</Select.Content>
		</Select.Root>
		<Select.Root type="single" value={settings.split} onValueChange={(v) => v && (settings.split = v as TeleprompterSplit)}>
			<Select.Trigger size="sm" aria-label="Split by" data-testid="teleprompter-split">{SPLITS.find((o) => o.value === settings.split)?.label}</Select.Trigger>
			<Select.Content>{#each SPLITS as o (o.value)}<Select.Item value={o.value} label={o.label} description={o.description} />{/each}</Select.Content>
		</Select.Root>
		<span class="text-muted-foreground">Speed {settings.speed}, text {settings.fontSize} px</span>
	</div>
	{#if body}<Teleprompter bind:open bind:settings content={body} title="Loomings" />{/if}
</div>
