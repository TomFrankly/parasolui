<!--
  The checks that enforce a rule, one link each, with where it stands right now (the token checks
  with the draft, the lints as last run).
-->
<script lang="ts">
	import { entries } from './catalog'
	import { statusLine } from './checks.svelte'
	import EntryLink from './EntryLink.svelte'

	let { rule }: { rule: number } = $props()

	const rows = $derived(entries.filter((e) => e.kind === 'check' && e.rules?.includes(rule)))
</script>

{#each rows as c (c.id)}<EntryLink id={c.id} note={statusLine(c)} />{/each}
