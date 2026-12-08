<!-- Spring easing: on in the kit (spring-easing.css, on the --parasol-spring-snappy token). The switch turns it off page-wide. Flip the switches, open the menu. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { SettingRow } from '@parasolui/ui/desktop'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { Switch } from '@parasolui/ui/switch'
	import { setFlourishFlags } from '@parasolui/ui/flourish/flag.svelte'

	let on = $state(true)
	// Page-wide while this example is open, like a host's preview: off lists the piece in
	// <html data-parasol-flourish-off>, which switches its stylesheet off.
	$effect(() => {
		setFlourishFlags({ 'spring-easing': on })
		return () => setFlourishFlags({})
	})

	let wifi = $state(true)
	let sync = $state(false)
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Spring easing" />Spring easing</label>
	<div class="flex flex-col rounded-lg border border-border px-3 py-1">
		<SettingRow label="Wi-Fi"><Switch bind:checked={wifi} aria-label="Wi-Fi" /></SettingRow>
		<SettingRow label="Sync in the background"><Switch bind:checked={sync} aria-label="Sync in the background" /></SettingRow>
		<SettingRow label="Sort by">
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}<Button {...props} variant="outline" size="sm">Name</Button>{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end">
					<DropdownMenu.Item>Name</DropdownMenu.Item>
					<DropdownMenu.Item>Date edited</DropdownMenu.Item>
					<DropdownMenu.Item>Date created</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</SettingRow>
	</div>
	<p class="caption">
		Flip the two switches in the box and open the menu. On, the knob and the opening menu move on the spring curve over its settle time: a
		quick start and a long, soft landing. The kit loads <code>spring-easing.css</code>, so this is on everywhere; the switch turns it off for the whole page while this example is open.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
