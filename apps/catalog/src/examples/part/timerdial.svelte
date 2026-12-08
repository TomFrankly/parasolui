<!-- TimerDial: drag the hand round to set 1 to 180 minutes; each hour fills another ring. Tab to the dial and use the arrow keys (Page Up/Down for 5 minutes, Home and End for the ends), or type in the fields. Read-only shows a time that can't change, as in the resume question. -->
<script lang="ts">
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'
	import { TimerDial } from '@parasolui/ui/writing'

	let seconds = $state(25 * 60)
	let readonly = $state(false)
	let sound = $state(false)
	let started = $state('')
</script>

<div class="flex flex-col items-start gap-4">
	<Label class="flex items-center gap-2"><Switch bind:checked={readonly} />Read-only</Label>
	<div class="rounded-lg border p-4">
		<TimerDial bind:seconds bind:sound {readonly} onstart={readonly ? undefined : (s) => (started = `Started ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)} oncancel={readonly ? undefined : () => (started = 'Canceled')} />
	</div>
	<span class="text-label text-muted-foreground" data-testid="dial-said">{started || `${seconds} seconds`}</span>
</div>
