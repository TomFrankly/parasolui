<!-- What `offline.start({ toaster })` shows when a new version is saved. Reload here only says what it would do. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { updateToast } from '@parasolui/ui/offline'
	import { toaster } from '../../toaster'
</script>

<Button size="sm" variant="secondary" onclick={() => toaster.show(updateToast(() => toaster.info('Saves your work, then reloads')))}>New version</Button>
