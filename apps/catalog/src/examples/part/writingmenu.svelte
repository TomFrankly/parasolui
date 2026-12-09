<!-- WritingMenu: the writing modes in a page's ⋯ menu, and WritingSettings, their Settings page. Paper and Hemingway are bound here as one page's; Focus mode is the window's (writingModes.focus). Tick Paper Mode and Paper Color and Paper Background appear under it, the menu staying open; the Settings page previews the sheet on its desk and tunes the motion effects. -->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { WritingMenu, WritingSettings, writingModes } from '@parasolui/ui/writing'
	import { shellTooltip } from '@parasolui/ui/desktop'

	let paper = $state(false)
	let hemingway = $state(false)
	let prompted = $state(0)
	const shortcuts = { focus: 'mod+shift+m', hemingway: 'mod+alt+e', paper: 'mod+alt+p' }
</script>

<div class="flex flex-col gap-4">
	<div class="flex items-center gap-3">
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} variant="ghost" size="icon-sm" aria-label="More" {@attach shellTooltip({ text: 'More' })}><ParasolIcon name="lucide:ellipsis" /></Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="start" class="min-w-56">
				<DropdownMenu.Item><ParasolIcon name="lucide:copy-plus" />Duplicate</DropdownMenu.Item>
				<DropdownMenu.Separator />
				<WritingMenu bind:paper bind:hemingway {shortcuts} onteleprompter={() => prompted++} onsettings={() => {}} />
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<span class="text-muted-foreground" data-testid="writing-chosen">Focus mode {writingModes.focus ? 'on' : 'off'}, Hemingway mode {hemingway ? 'on' : 'off'}, Paper mode {paper ? 'on' : 'off'}, Teleprompter opened {prompted}×</span>
	</div>
	<div class="max-w-xl rounded-lg border p-4">
		<WritingSettings />
	</div>
</div>
