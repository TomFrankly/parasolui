<script lang="ts">
	import { Tag } from '@parasolui/ui/tag'
	import { HUES } from '@parasolui/tokens/hues'
</script>

<div class="flex flex-wrap gap-1.5">
	{#each HUES as hue (hue)}<Tag label={hue} {hue} slug />{/each}
</div>
