<!--
  An app's Settings dialog whose code loads the first time it's opened (`lazy` and `openLater`), as
  the bench's sidebar Settings does. Pointing at the button starts the load (`preload`), so it's
  usually in by the press. Turn on "Fail the next load" first to see the toast: "Settings didn't
  load" with Try again, which fetches it again and then opens it.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'
	import { SettingRow, type SettingsPage } from '@parasolui/ui/desktop'
	import { lazy, openLater } from '@parasolui/views'
	import { toaster } from '../../toaster'

	let fail = $state(false)
	let open = $state(false)
	let wide = $state(false)
	const PAGES: SettingsPage[] = [{ id: 'general', label: 'General', icon: 'lucide:settings' }]
	// A real app imports its own file: lazy(() => import('./Settings.svelte'), 'Settings', { pick: (m) => m.default }).
	const settings = lazy(
		async () => {
			await new Promise((r) => setTimeout(r, 300))
			if (fail) {
				fail = false
				throw new Error('offline')
			}
			return import('@parasolui/ui/desktop')
		},
		'Settings',
		{ pick: (m) => m.SettingsDialog },
	)
</script>

<div class="flex flex-wrap items-center gap-4">
	<Button size="sm" variant="secondary" onpointerenter={settings.preload} disabled={settings.loading} onclick={() => openLater(settings, () => (open = true), { toaster })} data-testid="lazy-open">Settings</Button>
	<div class="flex items-center gap-2">
		<Switch id="lazy-fail" bind:checked={fail} disabled={!!settings.current} />
		<Label for="lazy-fail">Fail the next load</Label>
	</div>
</div>
{#if settings.current}
	<settings.current bind:open pages={PAGES}>
		{#snippet content()}
			<SettingRow label="Full width" description="Pages fill the window.">
				<Switch bind:checked={wide} aria-label="Full width" />
			</SettingRow>
		{/snippet}
	</settings.current>
{/if}
