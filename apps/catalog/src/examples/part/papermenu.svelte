<!-- papermenu: Paper menus. A page on a paper sheet whose menus take the paper's look when Paper menus is on (the sheet's data-parasol-paper-menus, PageShell `paperMenus`). Select text for the format bar, type / for the block menu, : for emoji, or use a block's grip. Try it with a dark theme: with Paper menus off the menus keep the app's theme. -->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'
	import { PaperDesk, PAPER_DESK_DEFAULT_COLOR } from '@parasolui/ui/paper'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'

	const p = (text: string) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Loomings' }] },
			p('Call me Ishmael. Some years ago, never mind how long precisely, I thought I would sail about a little and see the watery part of the world.'),
			p(''),
		],
	})
	let paperMenus = $state(true)
	let sepia = $state(false)
</script>

<div class="flex flex-col gap-4" data-testid="paper-menu-demo">
	<div class="flex items-center gap-4">
		<Label class="flex items-center gap-2"><Switch bind:checked={paperMenus} data-testid="paper-menus-switch" />Paper menus</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={sepia} />Sepia</Label>
	</div>
	<div class="relative h-96 overflow-hidden rounded-lg border">
		<PaperDesk color={PAPER_DESK_DEFAULT_COLOR} motion={false} />
		<div class="absolute inset-0 overflow-auto" data-parasol-paper>
			<div
				class="relative mx-auto my-8 max-w-xl p-8"
				data-parasol-paper-sheet
				data-parasol-paper-tone={sepia ? 'sepia' : 'white'}
				data-parasol-paper-menus={paperMenus ? 'paper' : 'app'}
				data-testid="paper-menu-sheet"
			>
				<PageEditor {doc} onchange={(d) => (doc = d)} emoji />
			</div>
		</div>
	</div>
</div>
