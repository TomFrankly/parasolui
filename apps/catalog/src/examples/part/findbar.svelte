<!-- FindBar on a few lines of text: the app finds the matches and passes the count; Replace is offered. -->
<script lang="ts">
	import { FindBar } from '@parasolui/ui/find-bar'

	let text = $state(['The cat sat on the mat.', 'A cat is not a dog.', 'Cats like warm windows.'])
	let query = $state('cat')
	let caseSensitive = $state(false)
	let at = $state(0)

	const re = (q: string, cs: boolean) => new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cs ? 'g' : 'gi')
	const total = $derived(query ? text.reduce((n, l) => n + (l.match(re(query, caseSensitive))?.length ?? 0), 0) : 0)

	/** Replaces the current match (the `at`th across the lines). */
	function replaceOne(r: string) {
		let left = at
		text = text.map((l) =>
			l.replace(re(query, caseSensitive), (m) => {
				const hit = left === 0
				left--
				return hit ? r : m
			}),
		)
		at = Math.max(0, Math.min(at, total - 1))
	}
	function replaceAll(r: string) {
		text = text.map((l) => l.replace(re(query, caseSensitive), r))
		at = 0
	}
</script>

<div class="flex flex-col gap-3">
	<FindBar bind:query bind:caseSensitive {total} current={total ? at + 1 : 0} replace onsearch={() => (at = 0)} onstep={(d) => total && (at = (at + d + total) % total)} onreplaceall={replaceAll} onreplace={replaceOne} />
	<ul class="text-body">
		{#each text as l, i (i)}<li>{l}</li>{/each}
	</ul>
</div>
