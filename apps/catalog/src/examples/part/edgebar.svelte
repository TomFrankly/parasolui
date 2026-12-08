<!-- edgeBar: a status bar someone can hide. The button's label is showHideLabel's ("Hide Status Bar" / "Show Status Bar"). Hidden, the bar gives up its room; move the pointer to the bottom edge of the window and it slides back until the pointer leaves. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { edgeBar, showHideLabel } from '@parasolui/ui/desktop'

	let shown = $state(true)
</script>

<div class="flex flex-col gap-3">
	<Button variant="outline" class="self-start" onclick={() => (shown = !shown)} data-testid="edgebar-toggle">{showHideLabel('Status Bar', shown)}</Button>
	<div class="flex h-40 max-w-md flex-col overflow-hidden rounded-lg border border-border">
		<div class="flex-1 p-3 text-muted-foreground">The page. Its text gets the status bar’s room while the bar is hidden.</div>
		<footer class="flex items-center justify-between border-t border-border px-3 py-1 text-muted-foreground" data-testid="edgebar-bar" {@attach edgeBar({ hidden: !shown, edge: 'bottom' })}>
			<span>412 words</span>
			<span>Saved</span>
		</footer>
	</div>
</div>
