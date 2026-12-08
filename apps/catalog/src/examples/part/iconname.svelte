<!-- IconName: the type of an icon prop. Here it is one of the catalog's registered names; the toolbar is typed with it. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { formatCount } from '@parasolui/ui/humanize'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import base from '@parasolui/ui/icons/base.json'
	import Code from '../../example/Code.svelte'

	const TOOLS: { label: string; icon: IconName }[] = [
		{ label: 'New', icon: 'lucide:plus' },
		{ label: 'Copy', icon: 'lucide:copy' },
		{ label: 'Delete', icon: 'lucide:trash-2' },
		{ label: 'Settings', icon: 'lucide:settings' },
	]
	let picked = $state(TOOLS[0]!)
	const count = Object.keys(base).length
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-3">
		<div class="flex gap-1">
			{#each TOOLS as tool (tool.label)}
				<Button variant={tool === picked ? 'secondary' : 'ghost'} size="icon-sm" aria-label={tool.label} aria-pressed={tool === picked} onclick={() => (picked = tool)} {@attach shellTooltip(tool.label)}><ParasolIcon name={tool.icon} class="size-4" /></Button>
			{/each}
		</div>
		<code class="text-label">icon: '{picked.icon}'</code>
	</div>
	<p class="m-0 text-label text-muted-foreground">Press a tool to see the name it was given. In this catalog <code>IconName</code> is one of {formatCount(count)} names, so a typo such as <code>'lucide:serach'</code> fails the type check. In an app that lists no names it is any string.</p>
	<Code
		code={`import type { IconName } from '@parasolui/ui/icons'

const TOOLS: { label: string; icon: IconName }[] = [
	{ label: 'New', icon: 'lucide:plus' },
	{ label: 'Copy', icon: 'lucide:copy' },
]

// Your app's icon module says which names exist:
declare global {
	interface ParasolIconNames extends Record<'lucide:plus' | 'lucide:copy', true> {}
}`}
	/>
</div>
