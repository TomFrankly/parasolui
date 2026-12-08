<!--
  One token, drawn the way you'd judge it: a colour as a swatch (text colours as text), a radius as
  a corner, a shadow under a card, a length as a bar, a type size as type, a duration or an easing
  as something that moves. It reads the token's own custom property, so it shows what the open
  theme (and anything overriding the token) really gives.

  `play` moves a motion specimen each time it changes.
-->
<script lang="ts">
	import type { Entry } from './catalog'

	let { token, value, big = false, play = 0 }: { token: Entry; value: string; big?: boolean; play?: number } = $props()

	const v = $derived(`var(${token.name})`)
	const look = $derived.by(() => {
		const { type, family, path = '' } = token
		if (type === 'color') return token.contrast || path.startsWith('text.') ? 'text' : 'fill'
		if (type === 'gradient') return 'gradient'
		if (type === 'shadow') return 'shadow'
		if (type === 'fontFamily') return 'font'
		if (type === 'duration' || type === 'cubicBezier') return 'motion'
		if (type === 'filter') return 'filter'
		if (type === 'dimension') {
			if (family === 'radius') return 'radius'
			if (family === 'type') return path.includes('.leading.') ? 'leading' : 'size'
			return 'length'
		}
		return 'value'
	})
	/** An easing's curve, when it is a cubic-bezier. */
	const curve = $derived.by(() => {
		const m = /cubic-bezier\(([^)]+)\)/.exec(value)
		const n = m?.[1].split(',').map(Number)
		if (!n || n.length !== 4 || n.some(Number.isNaN)) return value === 'linear' && token.type === 'cubicBezier' ? [0, 0, 1, 1] : null
		return n
	})
</script>

<span class="specimen" data-look={look} data-big={big || undefined} aria-hidden="true">
	{#if look === 'fill'}
		<span class="swatch" style:background="linear-gradient({v} 0 0), var(--checker)"></span>
	{:else if look === 'gradient'}
		<span class="swatch" style:background="{v}, var(--checker)"></span>
	{:else if look === 'text'}
		<span class="aa" style:color={v}>Aa</span>
	{:else if look === 'shadow'}
		<span class="card" style:box-shadow={v}></span>
	{:else if look === 'radius'}
		<span class="corner" style:border-radius={v}></span>
	{:else if look === 'font'}
		<span class="sample" style:font-family={v}>Ag 123</span>
	{:else if look === 'size'}
		<span class="sample" style:font-size={v}>Ag</span>
	{:else if look === 'leading'}
		<span class="lines" style:line-height={v}>One line<br />and the next</span>
	{:else if look === 'length'}
		<span class="bar" style:width="min({v}, 100%)"></span>
	{:else if look === 'filter'}
		<span class="frost"><span style:backdrop-filter={v}></span></span>
	{:else if look === 'motion'}
		{#if curve}
			<svg class="curve" viewBox="-0.1 -0.35 1.2 1.7">
				<path d="M0 1 C {curve[0]} {1 - curve[1]}, {curve[2]} {1 - curve[3]}, 1 0" />
			</svg>
		{/if}
		<span class="track">
			<span
				class="dot"
				data-end={play % 2 === 1 || undefined}
				style:transition-duration={token.type === 'duration' ? v : `${token.settleMs ?? 600}ms`}
				style:transition-timing-function={token.type === 'cubicBezier' ? v : 'var(--parasol-ease-standard)'}
			></span>
		</span>
	{:else}
		<span class="number">{value}</span>
	{/if}
</span>

<style>
	.specimen {
		--checker: repeating-conic-gradient(var(--parasol-tint-hover) 0 25%, transparent 0 50%) 0 0 / 12px 12px;
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
		min-width: 0;
		height: var(--parasol-space-12);
		color: var(--foreground);
	}
	.specimen[data-big] {
		height: 6rem;
	}
	.swatch {
		flex: 1;
		align-self: stretch;
		border-radius: var(--parasol-radius-6);
		box-shadow: inset 0 0 0 1px var(--parasol-edge-hair, var(--border)); /* translucent, so it shows on a dark swatch in a dark theme too */
	}
	.aa {
		font-size: 1.5rem;
		font-weight: 600;
		line-height: 1;
	}
	.specimen[data-big] .aa {
		font-size: 3rem;
	}
	.card,
	.corner {
		flex: none;
		width: var(--parasol-space-10);
		height: var(--parasol-space-10);
		margin-inline: auto;
		background: var(--background);
	}
	.specimen[data-big] :is(.card, .corner) {
		width: 4.5rem;
		height: 4.5rem;
	}
	.card {
		border-radius: var(--parasol-radius-6);
	}
	.corner {
		box-shadow: inset 0 0 0 1.5px var(--muted-foreground);
		background: var(--parasol-tint-hover);
	}
	.sample {
		overflow: hidden;
		white-space: nowrap;
		line-height: 1.2;
		color: var(--foreground-strong);
	}
	.lines {
		font-size: var(--parasol-type-body);
		white-space: nowrap;
		/* The gap between the lines is the thing shown. */
		background: var(--parasol-tint-hover);
	}
	.bar {
		flex: none;
		min-width: 1px;
		height: var(--parasol-space-2);
		border-radius: 1px;
		background: var(--primary);
	}
	.frost {
		flex: 1;
		align-self: stretch;
		border-radius: var(--parasol-radius-6);
		overflow: hidden;
		background: repeating-linear-gradient(45deg, var(--primary) 0 4px, var(--background) 0 10px);
		& span {
			display: block;
			width: 100%;
			height: 100%;
		}
	}
	.curve {
		flex: none;
		width: var(--parasol-space-7);
		height: var(--parasol-space-7);
		overflow: visible;
		& path {
			fill: none;
			stroke: var(--primary);
			stroke-width: 0.06;
			stroke-linecap: round;
		}
	}
	.track {
		container-type: inline-size;
		flex: 1;
		min-width: var(--parasol-space-12);
		height: var(--parasol-space-3);
		border-radius: 999px;
		background: var(--parasol-tint-hover);
	}
	.dot {
		display: block;
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
		border-radius: 50%;
		background: var(--primary);
		transition-property: transform;
		&[data-end] {
			transform: translateX(calc(100cqw - 0.75rem));
		}
	}
	.number {
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-title);
		color: var(--foreground-strong);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.specimen[data-big] .number {
		font-size: var(--parasol-type-heading);
	}
</style>
