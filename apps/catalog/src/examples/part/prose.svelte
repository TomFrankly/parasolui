<!-- Prose: one paragraph in each text role. -->
<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { Prose } from '@parasolui/ui/desktop'

	const TONES = [
		{ value: 'default', label: 'Default' },
		{ value: 'muted', label: 'Muted' },
	]
	let tone = $state('default')
</script>

<div class="flex flex-col items-start gap-3">
	<label class="flex items-center gap-2 text-label">Tone
		<Select.Root type="single" bind:value={tone}>
			<Select.Trigger size="sm" aria-label="Tone">{TONES.find((o) => o.value === tone)?.label}</Select.Trigger>
			<Select.Content align="end">
				{#each TONES as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
			</Select.Content>
		</Select.Root>
	</label>
	<Prose tone={tone as 'default' | 'muted'}>A ceramic mug with a wide handle. It keeps a drink warm for about an hour, and it is happiest on a desk near a window. Left alone overnight, it grows a ring that only a good scrub removes.</Prose>
	<p class="text-label text-muted-foreground">Switch the tone: default is for the main text, muted for a note beside it. In a wide pane the line stops at a readable length.</p>
</div>
