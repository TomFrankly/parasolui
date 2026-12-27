<script lang="ts">
	import { rootOpen } from './bits-root'

	let { told }: { told: (open: boolean) => void } = $props()
	const isOpen = rootOpen('Popover.Root')
	$effect.pre(() => told(isOpen()))
</script>
