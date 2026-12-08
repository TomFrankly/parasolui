<!-- connection: whether the browser thinks it is online, live, and the Notice it is for. -->
<script lang="ts">
	import { connection } from '@parasolui/ui/connection.svelte'
	import { StatusBadge } from '@parasolui/ui/desktop'
	import { Notice } from '@parasolui/ui/notice'
	import { Switch } from '@parasolui/ui/switch'
	import Code from '../../example/Code.svelte'

	let preview = $state(false)
	const offline = $derived(!connection.online || preview)
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-3 text-label">
		<span class="flex items-center gap-2"><code>connection.online</code><StatusBadge tone={connection.online ? 'ok' : 'warn'} label={String(connection.online)} /></span>
		<label class="flex items-center gap-2"><Switch bind:checked={preview} aria-label="Show the notice anyway" />Show the notice anyway</label>
	</div>
	<div class="flex min-h-28 max-w-sm flex-col gap-2 rounded-md bg-background py-2 text-body">
		{#if offline}<Notice tone="warn" icon="lucide:wifi-off">Offline. Showing what’s loaded.</Notice>{/if}
		<div class="flex flex-col gap-1 px-3">
			<span>Invoice for March</span>
			<span>Lunch on Friday?</span>
			<span>Your order has shipped</span>
		</div>
	</div>
	<p class="m-0 text-label text-muted-foreground">Turn Wi-Fi off, or pick Offline in the browser’s network tools. The badge flips and the notice shows. The switch shows the notice without going offline. True is only a hint: a failed fetch is the real signal.</p>
	<Code
		code={`import { connection } from '@parasolui/ui/connection.svelte'
import { Notice } from '@parasolui/ui/notice'

{#if !connection.online}
	<Notice tone="warn" icon="lucide:wifi-off">Offline. Showing what's loaded.</Notice>
{/if}`}
	/>
</div>
