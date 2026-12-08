<!-- createTheme: the app's theme state. The saved choice is applied the moment it's made, so a reload keeps the theme. -->
<script lang="ts">
	import { themeInfo } from '@parasolui/tokens/themes'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import Code from '../../example/Code.svelte'
	import { theme } from '../../theme.svelte'

	const code = `// src/theme.svelte.ts
import { createTheme } from '@parasolui/ui/theme.svelte'
export const theme = createTheme({ key: 'my-app:theme' })

// anywhere
<ThemeMenu {theme} />`
</script>

<div class="flex flex-col items-start gap-3">
	<ThemeMenu {theme} side="bottom" align="start" />
	<p class="text-body">Chosen: <strong>{theme.label}</strong> · shown: <strong>{themeInfo[theme.shown].label}</strong></p>
	<Code {code} />
</div>
