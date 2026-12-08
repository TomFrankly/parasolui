<!-- Rule 109: a code block has a hover bar (Copy, Wrap/Unwrap lines, Collapse/Expand when tall) and starts expanded. -->
<script lang="ts">
	import { CodeBlock } from '@parasolui/ui/code-block'

	const CODE = Array.from({ length: 24 }, (_, i) => `console.log('line ${i + 1}: a line long enough to show what wrapping does when the block is narrower than the code')`).join('\n')
</script>

<div class="flex max-w-xl flex-col gap-2">
	<CodeBlock code={CODE} language="js" />
	<p class="text-label text-muted-foreground">Rest on the block: Copy, Unwrap lines and Collapse. Collapsed, it shows its first lines and “Show all 24 lines”.</p>
</div>
