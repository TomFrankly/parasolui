<!--
  MarkupMode (and shellTipped, which its Tooltips tool reads): a small settings card to try markup mode on. The catalog already has MarkupMode at
  its root, so the button (or Option-Shift-M) turns the real toolbar on over the whole catalog.
-->
<script module lang="ts">
	export const also = ['part:shelltipped']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { ShortcutKeys } from '@parasolui/ui/shortcut-keys'
	import { markup, setMarkup } from '@parasolui/markup'
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-sm flex-col gap-2 rounded-lg border bg-background p-3">
		<div class="flex items-center gap-2">
			<span class="text-body flex-1 font-medium">Weekly summary</span>
			<Button size="icon-sm" variant="ghost" aria-label="Share" {@attach shellTooltip('Share')}><ParasolIcon name="lucide:share" class="size-4" /></Button>
			<Button size="icon-sm" variant="ghost" aria-label="Settings" {@attach shellTooltip({ text: 'Settings', keys: '⌘,' })}><ParasolIcon name="lucide:settings" class="size-4" /></Button>
		</div>
		<p class="text-body m-0 text-muted-foreground">Every Monday you get a short email with what changed in your projects last week.</p>
		<div class="flex justify-end gap-2">
			<Button size="sm" variant="outline">Not now</Button>
			<Button size="sm">Turn on</Button>
		</div>
	</div>
	<div class="flex items-center gap-2">
		<Button size="sm" variant="secondary" onclick={() => setMarkup(!markup.on)} data-testid="markup-example-toggle">
			{markup.on ? 'Turn Off Markup Mode' : 'Turn On Markup Mode'}
		</Button>
		<ShortcutKeys keys={['⌥', '⇧', 'M']} />
	</div>
	<p class="m-0 text-label text-muted-foreground">Turn it on, pick a tool and click the card: Text types over its words, Inspect shows every word it carries with its source line, Tooltips shows the two icon tooltips at once, Note pins a note, Style tries a font or color. With a part open in Inspect or Style, or while typing in the paragraph, Duplicate (<ShortcutKeys keys={['⌘', 'D']} />) puts a copy of it right after it to type a new paragraph into. With Text on, hover the paragraph's top or bottom edge and click the + to add an empty paragraph there. Copy Prompt puts every mark on the clipboard as one prompt.</p>
</div>
