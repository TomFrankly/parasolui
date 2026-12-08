<script module lang="ts">
	export const also = ['flourish:undo-toast']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { toaster } from '../../toaster'
</script>

<div class="flex flex-wrap gap-2">
	<Button size="sm" variant="secondary" onclick={() => toaster.success('Saved')}>Success</Button>
	<Button size="sm" variant="secondary" onclick={() => toaster.error("Couldn't save", { description: 'Check your connection and try again.' })}>Error</Button>
	<Button size="sm" variant="secondary" onclick={() => toaster.show({ status: 'success', title: 'Entry archived', action: { label: 'Undo', onClick: () => toaster.info('Restored') } })}>With Undo</Button>
</div>
