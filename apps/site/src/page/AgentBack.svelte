<!--
  Back, over the Agent page's card: the Human page again, through the header's own switch
  (page/audience.ts, `top.choose`), so the address, the switch and the history stay in step. The
  keyboard goes to the hero's Build with an agent, the button that leads back here.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { top } from './top.svelte'

	async function back() {
		top.choose?.('human')
		await tick()
		document.querySelector<HTMLElement>('[data-show-agent]')?.focus({ preventScroll: true })
	}
</script>

<Button variant="ghost" size="sm" onclick={back} data-testid="agent-back">
	<ParasolIcon name="lucide:chevron-left" />
	Back
</Button>
