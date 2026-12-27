<script lang="ts">
	import DesktopShell from './desktop/DesktopShell.svelte'
	import Fixture from './LatePortalFixture.test.svelte'

	let { open }: { open: Record<string, boolean> } = $props()
</script>

<DesktopShell><Fixture {open} /></DesktopShell>
