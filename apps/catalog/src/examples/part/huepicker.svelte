<!-- HuePicker: pick a tag's colour. The arrows move across the grid; Enter picks. -->
<script lang="ts">
	import { HuePicker, type Hue } from '@parasolui/ui/hue-picker'
	import { Tag } from '@parasolui/ui/tag'

	let hue = $state<Hue>('teal')
</script>

<div class="flex flex-col items-start gap-3">
	<Tag label="Design" {hue} />
	<HuePicker label="Color of Design" value={hue} onchange={(h) => (hue = h)} />
</div>
