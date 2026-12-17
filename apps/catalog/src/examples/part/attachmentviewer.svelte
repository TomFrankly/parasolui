<!--
  palette-data: the colors are inside a sample SVG file, the attachment being shown.
  AttachmentViewer: one file at a time, picked from a mail's attachments. Two are hostile: an
  HTML page with a script that would mark the window if it ran, and an SVG with a script, an
  onload and a foreignObject. The page shows as its source and opens in a tab as plain text; the
  SVG is cleaned before it shows. "Photo.png" is that same page under a picture's name.
  The settings above it try the options for a file opened as a page of its own: Images (Viewer shows
  them in the lightbox's viewer, inline), Actions (only where nothing else downloads), Keep PDFs open, and
  Cache shown files (each file shown once by showFileUrl, then drawn from its URL). Plan.key has
  its own label and icon, and the viewer reports each picture's or clip's size under it.
-->
<script module lang="ts">
	export const also = ['part:showfileurl']
</script>

<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { AttachmentViewer, showFileUrl, type MediaFacts, type ShownFile } from '@parasolui/ui/attachment-viewer'
	import { SettingRow } from '@parasolui/ui/desktop'
	import { Switch } from '@parasolui/ui/switch'

	/** What a script in a hostile file would do if it ran: the example says so under the viewer. */
	const RUNS = '<script>try { (window.opener || parent).document.body.dataset.attachmentRan = "1" } catch {}<\/script>'
	const PAGE = `<!doctype html>\n<title>Invoice</title>\n<h1>Pay now</h1>\n<p>Your account is on hold.</p>\n${RUNS}\n`
	const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 48 32" onload="parent.document.body.dataset.attachmentRan='1'"><script>parent.document.body.dataset.attachmentRan='1'<\/script><rect width="48" height="32" fill="#cfe8f0"/><circle cx="34" cy="9" r="5" fill="#f0b428"/><path d="M0 32 14 16 24 26 32 20 48 32Z" fill="#148c82"/><foreignObject width="48" height="32"><iframe xmlns="http://www.w3.org/1999/xhtml" src="https://example.com"></iframe></foreignObject></svg>`
	const PNG = 'iVBORw0KGgoAAAANSUhEUgAAADAAAAAgCAIAAADbtmxLAAAAdklEQVR42u3VsQmAMBSE4RsiQzindcZxCCexzggp0gQRPdEXDzy48of3NVGsW5EaDDJIHVSWqd/HoJ2GMWGw5tJkkEHCILlXpvgd+tOvI+W5LboH2ZEHnvcgu/MDL/Ygu8MDET3Irj8Q2uNWPWAGGWSQQQapgyqHqqPoLWbx7AAAAABJRU5ErkJggg=='
	const LOG = Array.from({ length: 400 }, (_, i) => `12:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')} sync: checked ${i + 1} of 400 files`).join('\n')
	const PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 44>>stream\nBT /F1 24 Tf 40 70 Td (Quarterly report) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n'

	const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
	const FILES = [
		{ name: 'Invoice.html', file: new Blob([PAGE], { type: 'text/html' }) },
		{ name: 'Drawing.svg', file: new Blob([SVG], { type: 'image/svg+xml' }) },
		{ name: 'Photo.png', file: new Blob([PAGE], { type: 'image/png' }) },
		{ name: 'Hills.png', file: new Blob([bytes(PNG)], { type: 'image/png' }) },
		{ name: 'Report.pdf', file: new Blob([PDF], { type: 'application/pdf' }) },
		{ name: 'Budget.pdf', file: new Blob([PDF.replace('Quarterly report', 'Budget 2027')], { type: 'application/pdf' }) },
		{ name: 'sync.log', file: new Blob([LOG], { type: 'text/plain' }) },
		{ name: 'Setup.exe', file: new Blob([new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0])], { type: 'application/x-msdownload' }) },
		{ name: 'Plan.key', file: new Blob([new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 0])]), label: 'Keynote deck', icon: 'lucide:presentation' },
	]
	let picked = $state('Invoice.html')
	const shown = $derived(FILES.find((f) => f.name === picked) ?? FILES[0])

	let picture = $state<'image' | 'viewer'>('image')
	let fallback = $state(false)
	let keepPdfs = $state(false)
	let cache = $state(false)
	let facts = $state<MediaFacts | null>(null)
	$effect(() => {
		void picked
		facts = null
	})

	/** Each file shown once and kept, as an app keeps its attachments: its URL lives as long as the cache. */
	const cached = new Map<string, Promise<ShownFile>>()
	const done = new Map<string, ShownFile>()
	let ready = $state<ShownFile | null>(null)
	$effect(() => {
		const f = shown
		const have = cache ? (done.get(f.name) ?? null) : null
		ready = have
		if (!cache || have) return
		let live = true
		let entry = cached.get(f.name)
		if (!entry) cached.set(f.name, (entry = showFileUrl(f.file, f.name)))
		entry.then((s) => {
			done.set(f.name, s)
			if (live) ready = s
		})
		return () => (live = false)
	})
	$effect(() => () => {
		for (const s of cached.values()) void s.then((x) => URL.revokeObjectURL(x.url))
	})
	const factsText = (f: MediaFacts) => [f.width && f.height ? `${f.width} × ${f.height}` : '', f.duration ? `${f.duration.toFixed(1)} s` : ''].filter(Boolean).join(', ')
</script>

<div class="flex flex-col gap-3">
	<label class="flex items-center gap-2 text-label">Attachment
		<Select.Root type="single" bind:value={picked}>
			<Select.Trigger size="sm" aria-label="Attachment to show">{picked}</Select.Trigger>
			<Select.Content align="start">
				{#each FILES as f (f.name)}<Select.Item value={f.name} label={f.name} />{/each}
			</Select.Content>
		</Select.Root>
	</label>

	<div class="flex max-w-md flex-col">
		<SettingRow label="Images" size="sm">
			<Select.Root type="single" bind:value={picture}>
				<Select.Trigger size="sm" aria-label="Images" data-testid="attachment-picture">{picture === 'viewer' ? 'Viewer' : 'Plain'}</Select.Trigger>
				<Select.Content align="end">
					<Select.Item value="image" label="Plain" />
					<Select.Item value="viewer" label="Viewer" />
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Download only for text and other files" size="sm"><Switch bind:checked={fallback} aria-label="Download only for text and other files" /></SettingRow>
		<SettingRow label="Keep PDFs open" size="sm"><Switch bind:checked={keepPdfs} aria-label="Keep PDFs open" /></SettingRow>
		<SettingRow label="Cache shown files" size="sm"><Switch bind:checked={cache} aria-label="Cache shown files" data-testid="attachment-cache" /></SettingRow>
	</div>

	<div class="h-[22rem] rounded-lg border border-border p-3">
		<AttachmentViewer
			file={cache && !ready ? null : shown.file}
			shown={cache ? ready : null}
			name={shown.name}
			key={shown.name}
			label={shown.label}
			icon={shown.icon}
			{picture}
			actions={fallback ? 'fallback' : 'always'}
			keep={keepPdfs ? 3 : 0}
			previewBytes={4096}
			onfacts={(f) => (facts = f)}
			data-testid="attachment-viewer"
		/>
	</div>
	{#if facts}<p class="text-label text-muted-foreground" data-testid="attachment-facts">{factsText(facts)}</p>{/if}

	<p class="text-label text-muted-foreground">Invoice.html and Photo.png are a page with a script: both show as text, and Open in New Tab opens plain text. Drawing.svg has a script, an onload and a foreignObject, all removed before it shows. Setup.exe can only be downloaded.</p>
</div>

