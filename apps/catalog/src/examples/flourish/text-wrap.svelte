<!-- Balanced & pretty wrap: on in the kit (text-wrap.css). The switch turns it off page-wide. Drag the box narrower. -->
<script lang="ts">
	import { Switch } from '@parasolui/ui/switch'
	import { setFlourishFlags } from '@parasolui/ui/flourish'

	let on = $state(true)
	// Page-wide while this example is open, like a host's preview: off lists the piece in
	// <html data-parasol-flourish-off>, which switches its stylesheet off.
	$effect(() => {
		setFlourishFlags({ 'text-wrap': on })
		return () => setFlourishFlags({})
	})
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Balanced and pretty wrap" />Balanced &amp; pretty wrap</label>
	<div class="scene w-80 max-w-full min-w-40 rounded-lg border border-border p-3">
		<h3 class="m-0 font-semibold leading-snug">Delete this workspace and everything in it for good?</h3>
		<p class="m-0 leading-snug">The pages, the flows and the history all go with it, and the people you shared it with lose their access too.</p>
		<ul class="m-0 leading-snug">
			<li>Anyone with a link to one of its pages will see that the page is gone.</li>
		</ul>
	</div>
	<p class="caption">
		Drag the box’s bottom right corner to change its width, and flip the switch at each width. On, the heading splits into lines of about the
		same length, and the paragraph and the list item avoid ending on one short word. The kit loads <code>text-wrap.css</code>, so this is on everywhere but the text of the page editor, where long pages would slow down in Safari; the switch turns it off for the whole page while this example is open.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.scene {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		overflow: hidden;
		resize: horizontal;
		font-size: var(--parasol-type-body);
		& h3 {
			font-size: var(--parasol-type-title);
		}
		& ul {
			padding-inline-start: var(--parasol-space-4);
		}
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
