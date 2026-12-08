<!-- ChatActions: under a finished answer. Copy copies its Markdown; Ask again shows on the newest answer; the app adds its own buttons after them. -->
<script lang="ts">
	import { ChatActions } from '@parasolui/ui/chat'
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'

	let said = $state('')
</script>

<div class="flex flex-col gap-2">
	<p class="m-0">Runes are compiler signals you write as functions.</p>
	<ChatActions
		copy="Runes are compiler signals you write as functions."
		onagain={() => (said = 'Asked again.')}>
		<Button
			variant="ghost"
			size="xs"
			class="text-muted-foreground"
			onclick={() => (said = 'Added to the page.')}><ParasolIcon name="lucide:plus" />Add to page</Button>
	</ChatActions>
	<p
		class="m-0 text-label text-muted-foreground"
		aria-live="polite">{said}</p>
</div>
