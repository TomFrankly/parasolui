<!-- AppearanceSettings: an app's Appearance page. Bound here: what the sidebar collapses to, and the Accessibility rows (Text size, Reduce motion), which the app applies itself. -->
<script lang="ts">
	import { AppearanceSettings, type TextSize } from '@parasolui/ui/appearance-settings'
	import type { SidebarCollapse } from '@parasolui/ui/desktop'
	import { look } from '../../look.svelte'
	import { theme } from '../../theme.svelte'

	let collapse = $state<SidebarCollapse>('rail')
	let textSize = $state<TextSize>('default')
	let reduceMotion = $state(false)
</script>

<div class="flex max-w-xl flex-col gap-3">
	<AppearanceSettings {theme} {look} oncustomize={() => {}} bind:collapse bind:textSize bind:reduceMotion />
	<p class="text-label text-muted-foreground" data-testid="appearance-chosen">Collapse to {collapse}, text size {textSize}, Reduce motion {reduceMotion ? 'on' : 'off'}. The app applies them: `density="large"` on its shell, `setMotion('reduced')`.</p>
</div>
