<script lang="ts" module>
	/** The panel is the stack made visible, so one example shows both. */
	export const also = ['part:commandstack']
</script>

<!--
  A CommandStack over a few made-up links, with the catalog's toaster: Archive or Star them, then
  undo from the toast, the buttons, or by clicking a row in the history. Hover a row to see what
  going back to it would undo.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { CommandStack } from '@parasolui/ui/command-stack.svelte'
	import { HistoryPanel } from '@parasolui/ui/desktop'
	import { toaster } from '../../toaster'

	const history = new CommandStack({ toaster })
	let archived = $state(0)
	let starred = $state(0)
	const archive = (n: number) => history.run({ label: `Archived ${n} ${n === 1 ? 'link' : 'links'}`, do: () => (archived += n), undo: () => (archived -= n) })
	const star = () => history.run({ label: 'Starred a link', do: () => starred++, undo: () => starred-- })
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-2">
		<Button size="sm" variant="secondary" onclick={() => archive(3)}>Archive 3 links</Button>
		<Button size="sm" variant="secondary" onclick={() => archive(1)}>Archive 1 link</Button>
		<Button size="sm" variant="secondary" onclick={star}>Star a link</Button>
		<Button size="sm" variant="ghost" disabled={!history.canUndo} onclick={() => history.undo()}>Undo</Button>
		<Button size="sm" variant="ghost" disabled={!history.canRedo} onclick={() => history.redo()}>Redo</Button>
	</div>
	<p class="m-0 text-label text-muted-foreground" aria-live="polite">{archived} archived, {starred} starred</p>
	<div class="max-w-xs rounded-md border border-border-subtle p-1"><HistoryPanel stack={history} /></div>
</div>
