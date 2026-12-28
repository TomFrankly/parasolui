<!-- The demos on a page of their own (demos.html): the chosen demo filling the window, the switcher under it. -->
<script lang="ts">
	import DemoFrame from './DemoFrame.svelte'
	import DemoSwitcher from './DemoSwitcher.svelte'
</script>

<div class="flex h-full min-h-0 min-w-0 flex-col gap-3 p-3" data-demo-stage>
	<div class="flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-border">
		<DemoFrame />
	</div>
	<div class="flex shrink-0 justify-center">
		<DemoSwitcher />
	</div>
</div>
