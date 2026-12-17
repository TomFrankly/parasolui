<!-- FocusExitButton and PageShell's Focus mode: turn Focus mode on and the bar slides up without moving the text, and a fade takes its place. Point at the top edge to bring the bar back; it stays while ⋯'s menu is open. The button left of ⋯ leaves Focus mode. The page sits centered in its pane while its cover runs from the pane's left edge to the scrollbar (gutterVariable); the fade stops at the scrollbar (endGutter). Show title off is `titleHidden` and Margins off is `margins={false}`: a page that is only its text, close to the pane's edges, as a code editor's file. -->
<script module lang="ts">
	export const also = ['part:endgutter', 'part:guttervariable']
</script>

<script lang="ts">
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { FocusExitButton } from '@parasolui/ui/writing'
	import { PageEditor } from '@parasolui/editor'
	import { PageShell } from '@parasolui/views'
	import { LIGHTHOUSE } from '../../sample-pictures'

	const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	const lines = [
		'Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse, I thought I would sail about a little and see the watery part of the world.',
		'Whenever I find myself growing grim about the mouth, I account it high time to get to sea as soon as I can.',
		'There now is your insular city of the Manhattoes, belted round by wharves as Indian isles by coral reefs.',
		'Circumambulate the city of a dreamy Sabbath afternoon. Go from Corlears Hook to Coenties Slip, and from thence, by Whitehall, northward.',
		'Posted like silent sentinels all around the town, stand thousands upon thousands of mortal men fixed in ocean reveries.',
		'But look! here come more crowds, pacing straight for the water, and seemingly bound for a dive.',
	]
	let doc = $state<unknown>({ type: 'doc', content: [...lines, ...lines].map(p) })
	let focus = $state(false)
	let paper = $state(false)
	let showTitle = $state(true)
	let margins = $state(true)
	let title = $state('Loomings')
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-4">
		<Label class="flex items-center gap-2"><Switch bind:checked={focus} data-testid="focus-demo-switch" />Focus mode</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={paper} />Paper mode</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={showTitle} data-testid="focus-demo-title" />Show title</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={margins} data-testid="focus-demo-margins" />Margins</Label>
	</div>
	<div class="h-96 max-w-2xl overflow-hidden rounded-lg border" data-testid="focus-demo">
		<PageShell bind:title {focus} {paper} titleHidden={!showTitle} {margins} cover={LIGHTHOUSE} toc={false} label="Loomings page" data-testid="focus-demo-page">
			{#snippet bar()}
				<span class="fx-crumb">Moby-Dick / Loomings</span>
				<FocusExitButton shown={focus} shortcut="mod+shift+m" onclick={() => (focus = false)} />
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="ghost" size="icon-sm" class="text-muted-foreground" aria-label="Page menu" data-testid="focus-demo-menu" {@attach shellTooltip('Page menu')}><ParasolIcon name="lucide:ellipsis" class="size-4" /></Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="min-w-56">
						<DropdownMenu.CheckboxItem bind:checked={focus}>Focus mode</DropdownMenu.CheckboxItem>
						<DropdownMenu.CheckboxItem bind:checked={paper}>Paper mode</DropdownMenu.CheckboxItem>
						<DropdownMenu.Separator />
						<DropdownMenu.Item><ParasolIcon name="lucide:copy-plus" />Duplicate</DropdownMenu.Item>
						<DropdownMenu.Item><ParasolIcon name="lucide:link" />Copy link</DropdownMenu.Item>
						<DropdownMenu.Item><ParasolIcon name="lucide:trash-2" />Move to trash</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/snippet}
			<div data-toc-content><PageEditor {doc} onchange={(d) => (doc = d)} label="Loomings page" /></div>
		</PageShell>
	</div>
</div>

<style>
	.fx-crumb {
		flex: 1;
		min-width: 0;
		padding-inline: var(--parasol-space-2);
		color: var(--muted-foreground);
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
</style>
