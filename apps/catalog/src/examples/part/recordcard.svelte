<!-- RecordCard: three records as cards. One has a cover, one is selected (press a card to select it), one shows its tags. -->
<script lang="ts">
	import { RecordCard } from '@parasolui/ui/record-card'
	import { TagList } from '@parasolui/ui/value'

	let selected = $state('brief')

	/** A cover drawn from the theme's hues, so the example needs no picture file. Null (the "no picture" box) until it is drawn. */
	let cover = $state<string | null>(null)
	function draw(el: HTMLElement) {
		const of = (token: string) => ((el.style.color = `var(${token})`), getComputedStyle(el).color)
		const [sky, sun, hill] = [of('--parasol-hue-blue-tint'), of('--parasol-hue-amber'), of('--parasol-hue-blue')]
		el.style.color = ''
		cover = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><rect width="160" height="100" fill="${sky}"/><circle cx="118" cy="30" r="14" fill="${sun}"/><path d="M0 100 50 48l34 30 22-18 54 40z" fill="${hill}"/></svg>`)}`
	}
</script>

<div class="grid w-full max-w-2xl grid-cols-3 items-start gap-3" role="listbox" aria-label="Records" {@attach draw}>
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<RecordCard title="Spring campaign" image={cover} selected={selected === 'campaign'} role="option" onclick={() => (selected = 'campaign')}>
		<span class="line">Due Mar 4</span>
	</RecordCard>
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<RecordCard title="Write the brief" selected={selected === 'brief'} role="option" onclick={() => (selected = 'brief')}>
		<span class="line">In progress</span>
	</RecordCard>
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<RecordCard title="Launch checklist" selected={selected === 'launch'} role="option" onclick={() => (selected = 'launch')}>
		<TagList items={[{ label: 'Urgent', hue: 'orange' }, { label: 'Work', hue: 'blue' }, { label: 'Website', hue: 'green' }]} />
	</RecordCard>
</div>

<style>
	.line {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
