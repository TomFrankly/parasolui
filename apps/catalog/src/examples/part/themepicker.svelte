<!-- ThemePicker and ThemeMenu: the button says "Theme" (rule 84) and opens the picker; a pick changes this whole window's theme. -->
<script lang="ts">
	import { ThemeMenu, ThemePicker } from '@parasolui/ui/theme-picker'
	import { theme } from '../../theme.svelte'
</script>

<div class="flex flex-wrap items-start gap-6">
	<ThemeMenu {theme} side="bottom" align="start" />
	<div class="h-96 overflow-hidden rounded-lg border border-border bg-popover">
		<ThemePicker {theme} autofocus={false} class="h-full" />
	</div>
</div>
