<!-- DetailSection: three kinds of content under the same heading and gap that DetailFields' title has; Labels has an action at the end of its heading. -->
<script lang="ts">
	import { DetailFields, DetailSection, Prose } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { MeterList } from '@parasolui/ui/meter'
	import { Tag } from '@parasolui/ui/tag'
</script>

<div class="flex flex-col gap-3">
	<div>
		<DetailSection title="About"><Prose>A ceramic mug with a wide handle. It keeps a drink warm for about an hour.</Prose></DetailSection>
		<DetailSection title="Labels">
			{#snippet actions()}<Button variant="ghost" size="xs">Edit</Button>{/snippet}
			<div class="flex flex-wrap gap-1.5"><Tag hue="brown" label="Stoneware" /><Tag hue="green" label="In stock" /><Tag hue="blue" label="Gift" /></div>
		</DetailSection>
		<DetailSection title="Storage">
			<MeterList
				items={[
					{ key: 'photos', label: 'Photos', value: 62 },
					{ key: 'notes', label: 'Notes', value: 14 },
				]}
				label="Storage by kind"
			/>
		</DetailSection>
		<DetailFields
			fields={[
				{ label: 'Holds', value: '350 ml' },
				{ label: 'Made in', value: 'Portugal' },
			]}
			title="Properties"
		/>
	</div>
	<p class="text-label text-muted-foreground">Three DetailSections and one DetailFields. Compare the headings and the space above each: they match.</p>
</div>
