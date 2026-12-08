<!-- ContentTable: a table in reading content (an answer, an article): a rounded edge, a tinted header, striped rows, sideways scroll when wide, and a Copy as Markdown tab under its corner. -->
<script lang="ts">
	import { ContentTable } from '@parasolui/ui/content-table'

	const runes = [
		['$state', 'Declares reactive state'],
		['$derived', 'A value computed from other state'],
		['$effect', 'Runs side effects when what it reads changes'],
		['$props', "Declares a component's props"],
		['$bindable', 'Marks a prop as two-way bindable'],
	]
</script>

<div class="flex max-w-xl flex-col gap-5">
	<ContentTable>
		<table>
			<thead><tr><th>Rune</th><th>Purpose</th></tr></thead>
			<tbody>
				{#each runes as [rune, purpose] (rune)}
					<tr><td><code>{rune}</code></td><td>{purpose}</td></tr>
				{/each}
			</tbody>
		</table>
	</ContentTable>
	<ContentTable>
		<table>
			<thead>
				<tr><th>Aspect</th><th>CSS Grid</th><th>Flexbox</th><th style="text-align: right">Since</th></tr>
			</thead>
			<tbody>
				<tr><td>Dimensions</td><td>Two-dimensional (rows and columns)</td><td>One-dimensional (a single row or column)</td><td style="text-align: right">2017</td></tr>
				<tr><td>Primary use</td><td>Page-level layouts and complex grids</td><td>Component-level layouts and alignment</td><td style="text-align: right">2015</td></tr>
				<tr><td>Overlapping items</td><td>Supported (items can share cells)</td><td>Not a typical use case</td><td style="text-align: right">—</td></tr>
			</tbody>
		</table>
	</ContentTable>
	<p class="text-label text-muted-foreground">Copy as Markdown copies the table as a GitHub-flavoured Markdown table, keeping each column's alignment. Squeeze the window: a wide table scrolls sideways inside its edge.</p>
</div>
