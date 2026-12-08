<!--
  revealTheme: a theme change spreads out in a circle from the button that made it, as a view
  transition. ThemePicker and AppearanceSettings already use it; this calls it directly.
-->
<script module lang="ts">
	export const also = ['flourish:theme-reveal']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { revealTheme } from '@parasolui/ui/motion/theme-reveal'
	import { Switch } from '@parasolui/ui/switch'
	import Code from '../../example/Code.svelte'
	import { theme } from '../../theme.svelte'

	let reduced = $state(false)
	const supported = typeof document !== 'undefined' && typeof document.startViewTransition === 'function'
	const dark = $derived(theme.shown === 'dark')

	function flip(e: MouseEvent) {
		void revealTheme(() => theme.set(dark ? 'light' : 'dark'), { from: e, reduced })
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-3">
		<Button size="sm" variant="secondary" onclick={flip}>{dark ? 'Light' : 'Dark'}</Button>
		<label class="flex items-center gap-2 text-label"><Switch bind:checked={reduced} aria-label="Animations disabled" />Animations disabled (<code>reduced</code>)</label>
	</div>
	<p class="m-0 text-label text-muted-foreground">
		Press the button. The new theme grows out from where you clicked. Under reduced motion it crossfades; with the switch on it just changes.
		{#if !supported}This browser has no view transitions, so the theme just changes here.{/if}
	</p>
	<Code
		code={`import { revealTheme } from '@parasolui/ui/motion/theme-reveal'

<Button onclick={(e) => revealTheme(() => theme.set('dark'), { from: e })}>Dark</Button>`}
	/>
</div>
