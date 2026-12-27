<!--
  A few lines of code in an example: how a helper or a type is used, when there is little to see.
  `<Code code={`import { cn } from '@parasolui/ui/utils'`} />`
-->
<script lang="ts">
	import { CopyButton } from '@parasolui/ui/copy-button'
	import { scrollStop } from '@parasolui/ui/desktop'

	let { code, label = 'Copy the code' }: { code: string; label?: string } = $props()
</script>

<div class="code">
	<pre class="leading-normal parasol-focus-inset" {@attach scrollStop()}><code>{code}</code></pre>
	<CopyButton text={code} {label} />
</div>

<style>
	/* As wide as the space it's in at most: a long line scrolls in the pre, it doesn't widen the box. */
	.code {
		max-width: 100%;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-1) var(--parasol-space-1) var(--parasol-space-1) var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	pre {
		flex: 1;
		min-width: 0;
		margin: 0;
		padding-block: var(--parasol-space-1-5);
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-label);
		overflow-x: auto;
		overscroll-behavior-x: none;
		tab-size: 2;
		user-select: text;
	}
</style>
