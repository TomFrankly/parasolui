<!-- CurveEditor: an easing curve with two handles, a running preview dot and presets. The 0–1 square keeps its size; an overshoot draws in the headroom above and below it. -->
<script lang="ts">
	import { SettingRow } from '@parasolui/ui/desktop'
	import { CurveEditor, cssBezier, type Bezier } from '@parasolui/ui/curve-editor'

	let glide = $state<Bezier>([0.34, 1.56, 0.64, 1])
	let snap = $state<Bezier>([0.5, -0.8, 0.3, 1.9])
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-md flex-col">
		<SettingRow label="Door glide"><CurveEditor bind:value={glide} label="Door glide" reset={[0.25, 0.1, 0.25, 1]} /></SettingRow>
		<SettingRow label="Spring snap"><CurveEditor bind:value={snap} label="Spring snap" reset={[0.68, -0.6, 0.32, 1.6]} preview={false} /></SettingRow>
	</div>
	<div class="flex items-center gap-3">
		<span class="text-label text-muted-foreground">As CSS:</span>
		<span class="glide-box bg-muted relative h-6 w-48 rounded-md" aria-hidden="true"><span class="glide-dot bg-primary absolute top-1 size-4 rounded-full" style:animation-timing-function={cssBezier(glide)}></span></span>
	</div>
	<p class="text-label text-muted-foreground">
		Drag a handle, or pick a preset. Focus a handle: Left and Right move its time, Up and Down its progress, Shift takes ten steps. The shaded 0–1 square keeps its size: Back out's overshoot draws in the room above it. Only a handle past that room rescales the view, once you let go, as Spring snap's has. Double-click a graph to go back to its reset curve.
	</p>
</div>

<style>
	.glide-dot {
		animation: glide 1.6s infinite alternate;
	}
	@keyframes glide {
		from {
			left: var(--parasol-space-1);
		}
		to {
			left: calc(100% - var(--parasol-space-5));
		}
	}
</style>
