<!-- codeViews: code blocks in PageEditor. Point at a block for its bar (Copy, Collapse, Wrap, ⋯ Line numbers); its language opens a list you can filter. Tab and Shift+Tab indent lines. The switches are an app's Settings (`codeBlocks`). -->
<script lang="ts">
	import { PageEditor, CODE_DEFAULTS } from '@parasolui/editor'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'
	import * as Select from '@parasolui/ui/select'

	const uid = $props.id()
	const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	const code = (language: string, text: string) => ({ type: 'code_block', attrs: { language }, content: text ? [{ type: 'text', text }] : [] })
	const long = Array.from({ length: 30 }, (_, i) => `  { id: ${i + 1}, name: 'Row ${i + 1}', done: ${i % 3 === 0} },`).join('\n')
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			p('A code block in TypeScript. Put the caret in it and press Tab, or select lines and press Shift+Tab.'),
			code('ts', "export function greet(name: string): string {\n  // A friendly hello\n  return `Hello, ${name}!`\n}\n\nconst answer = 42"),
			p('A tall one, which can collapse to 380px:'),
			code('js', `const rows = [\n${long}\n]`),
			p('An empty block says Code where you type:'),
			code('', ''),
		],
	})
	let o = $state({ ...CODE_DEFAULTS })
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-4">
		<Label class="flex items-center gap-2"><Switch bind:checked={o.wrap} />Wrap lines</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={o.lineNumbers} />Line numbers</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={o.collapsed} />Collapse tall blocks</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={o.tabIndent} />Indent with Tab</Label>
		<div class="flex items-center gap-2">
			<Label for="{uid}-tab">Tab size</Label>
			<Select.Root type="single" value={String(o.tabSize)} onValueChange={(v) => (o.tabSize = Number(v))}>
				<Select.Trigger id="{uid}-tab" size="sm">{o.tabSize} spaces</Select.Trigger>
				<Select.Content>
					<Select.Item value="2" label="2 spaces" />
					<Select.Item value="4" label="4 spaces" />
				</Select.Content>
			</Select.Root>
		</div>
	</div>
	<div class="h-96 max-w-2xl overflow-auto rounded-lg border p-4 pl-10">
		<PageEditor {doc} onchange={(d) => (doc = d)} codeBlocks={o} />
	</div>
</div>
