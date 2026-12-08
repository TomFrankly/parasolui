<!--
  A status bar with JobStatus in it. Start an export (it counts up and can be cancelled) or a sync
  (it can't tell how far it is, and can't be cancelled); press the status to see them.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { JobStatus, PaneFoot, createJobs } from '@parasolui/ui/desktop'

	const jobs = createJobs()

	function exportPages() {
		let done = 0
		const job = jobs.start({ label: 'Exporting 12 pages', detail: '0 of 12', progress: 0, cancel: () => clearInterval(timer) })
		const timer = setInterval(() => {
			done += 1
			job.update({ progress: done / 12, detail: `${done} of 12` })
			if (done === 12) {
				clearInterval(timer)
				job.done()
			}
		}, 600)
	}

	function sync() {
		const job = jobs.start({ label: 'Syncing' })
		setTimeout(job.done, 5000)
	}

	$effect(() => () => {
		for (const job of [...jobs.list]) jobs.cancel(job.id)
	})
</script>

<div class="flex flex-col gap-2">
	<div class="flex gap-2">
		<Button size="sm" variant="outline" onclick={exportPages}>Export</Button>
		<Button size="sm" variant="outline" onclick={sync}>Sync</Button>
	</div>
	<div class="flex h-32 flex-col overflow-hidden rounded-lg border border-border">
		<p class="m-0 flex-1 p-3 text-label text-muted-foreground">The page</p>
		<PaneFoot label="Status bar">
			<span class="px-2 tabular-nums">1,204 words</span>
			<span class="flex-1"></span>
			<JobStatus {jobs} />
		</PaneFoot>
	</div>
	<p class="text-label text-muted-foreground">The status shows only while something runs: one job’s label and percent, or how many are running. Its popover lists each job with its progress and a Cancel button when the job can be stopped.</p>
</div>
