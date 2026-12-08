<!-- PictureInfo: a picture's details as a menu. Choose a row to copy its value; the menu stays open. The last item opens the picture's page at its source. -->
<script lang="ts">
	import { PictureInfo } from '@parasolui/ui/picture-info'
	import { Button } from '@parasolui/ui/button'
	import { COMMONS_LIKE } from '../../sample-pictures'

	let open = $state(false)
	let button = $state<HTMLElement | null>(null)
</script>

<div class="flex items-start gap-3">
	<img src={COMMONS_LIKE.src} alt="" class="h-24 w-40 rounded-lg object-cover" />
	<Button bind:ref={button} variant="outline" size="sm" aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)} data-testid="info-button">Info</Button>
	{#if open}<PictureInfo picture={COMMONS_LIKE} anchor={button} align="start" onclose={() => (open = false)} />{/if}
</div>
