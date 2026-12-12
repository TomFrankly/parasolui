<!-- Icon values: one shape for an icon from a set, an emoji or a picture. A plain string is an icon too, so a text property can hold one; anything else is no icon. -->
<script lang="ts">
	import { Icon } from '@parasolui/ui/icon-picker'
	import { iconOf } from '@parasolui/ui/icon-value'

	const inputs = ['lucide:house', 'tabler:bolt', '🚀', '🇳🇴', 'https://example.com/logo.png', 'not an icon']
</script>

<table class="text-body">
	<thead><tr><th class="pr-4 text-left font-medium">Stored</th><th class="pr-4 text-left font-medium">Value</th><th class="text-left font-medium">Drawn</th></tr></thead>
	<tbody>
		{#each inputs as text (text)}
			{@const value = iconOf(text)}
			<tr>
				<td class="pr-4 font-mono text-label wrap-anywhere">{text}</td>
				<td class="pr-4 font-mono text-label text-muted-foreground wrap-anywhere">{value ? JSON.stringify(value) : 'null'}</td>
				<td><Icon value={value?.type === 'picture' ? null : value} size="1.125rem" /></td>
			</tr>
		{/each}
	</tbody>
</table>
