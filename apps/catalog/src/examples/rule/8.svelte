<!-- Rule 8: click into each field. One has a grey fill and a blue focus; the kit's stay neutral. -->
<script lang="ts">
	import { Input } from '@parasolui/ui/input'
	import { Textarea } from '@parasolui/ui/textarea'
	import Compare from '../../example/Compare.svelte'
	import Tinted from './8.dont.svelte'

	let name = $state('')
	let note = $state('')
</script>

<Compare dontNote="A gray fill at rest. Click in: the border and the ring turn the accent blue." okNote="No fill: the field shows the surface under it. Point at it, then click in: the border gets a little stronger and a soft neutral halo appears.">
	{#snippet dont()}<Tinted />{/snippet}
	{#snippet ok()}
		<div class="fields">
			<Input bind:value={name} placeholder="Search options…" aria-label="Search options" />
			<Textarea bind:value={note} placeholder="Add a note" aria-label="Note" />
		</div>
	{/snippet}
</Compare>

<style>
	.fields {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
</style>
