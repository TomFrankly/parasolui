<!-- parasol(): the Vite plugin. Its two jobs seen live: an icon from the app's icon module, and a flourish flag's default. -->
<script lang="ts">
	import { flourishOn } from '@parasolui/ui/flourish'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { StatusBadge } from '@parasolui/ui/desktop'
	import Code from '../../example/Code.svelte'

	const copyMorph = $derived(flourishOn('copy-morph'))
</script>

<div class="flex flex-col gap-3">
	<div class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
		<code class="text-(length:--parasol-type-label) text-muted-foreground">icons</code>
		<div class="flex items-center gap-2 text-(length:--parasol-type-body)"><ParasolIcon name="lucide:coffee" class="size-4" /> drawn from this app’s icon module, with no request</div>
		<code class="text-(length:--parasol-type-label) text-muted-foreground">flourishes</code>
		<div class="flex items-center gap-2 text-(length:--parasol-type-body)"><code class="text-(length:--parasol-type-label)">flourishOn('copy-morph')</code><StatusBadge tone={copyMorph ? 'ok' : 'neutral'} label={copyMorph ? 'on' : 'off'} /></div>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">The catalog’s own config, plus one override. <code>icons</code> is the module ParasolIcon imports as <code>#app-icons</code>. <code>flourishes</code> changes a flag’s default for this app.</p>
	<Code
		code={`// vite.config.ts
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'

export default defineConfig({
	plugins: [
		svelte(),
		tailwindcss(),
		parasol({ icons: 'src/app-icons.ts', flourishes: { 'copy-morph': true } }),
	],
})`}
	/>
</div>
