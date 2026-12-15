<script lang="ts">
	/*
	 * A soft, diffuse light falling from far above the page's top-left corner, across the hero, with fine dust drifting in it.
	 * Dark themes only: in a light theme it fades away and the dust stops.
 * The terminal themes (Hacker, Terminal Amber) get a vignette of text instead: a grid of characters
 * around the page's edges, clear in the middle, slowly changing one character at a time.
	 * The light is a blurred CSS gradient; the dust is one small canvas. It sits behind the page's
	 * content (z-index -1 on the page's root), so the headline and the demo window paint over it.
	 * main.ts mounts it once; take that line out to remove it.
	 */
	import { onMount } from 'svelte'

	/** Which look to show. 'window' is sunlight through a window; 'spotlight' a narrower, brighter shaft; 'haze' a wide, faint wash with more dust. */
	const VARIANT: Variant = 'window'

	type Variant = 'window' | 'spotlight' | 'haze'
	type Look = {
		/** The light's direction, in degrees right of straight down. */
		angle: number
		/** How wide the light opens, in degrees. */
		spread: number
		/** Its strength at the middle, 0–100 (% of the page's ink color). */
		strength: number
		/** How far back along its direction the light comes from, px from the page's top-left corner. */
		distance: number
		/** How far past the corner it carries before it fades out, px. */
		reach: number
		/** Dust per 100,000 px² of the layer, capped at `maxDust`. */
		density: number
		maxDust: number
	}
	const LOOKS: Record<Variant, Look> = {
		window: { angle: 56, spread: 30, strength: 20, distance: 1200, reach: 1700, density: 6, maxDust: 120 },
		spotlight: { angle: 52, spread: 18, strength: 24, distance: 1400, reach: 1700, density: 4, maxDust: 80 },
		haze: { angle: 58, spread: 44, strength: 15, distance: 1000, reach: 1900, density: 8, maxDust: 160 },
	}
	const look = LOOKS[VARIANT]

	/** The terminal themes, by their class on <html>; they get the text vignette instead of the light. */
	const TERMINAL = ['parasol-hacker', 'parasol-terminalAmber']
	/** The text vignette: a cell's size in px, its characters, how strong it gets at the edges (0–1), how often a cell changes (per second), and how far in from the edges it reaches (0 is the middle, 1 the edge). */
	const TEXT = { cellW: 16, cellH: 26, chars: '.:-=+*#%01<>/\\|[]{}', strength: 0.16, change: 0.175, reach: 0.42 }

	let layer: HTMLDivElement
	let canvas: HTMLCanvasElement
	let text: HTMLCanvasElement
	/** Whether a terminal theme is on, so the markup shows the text instead of the light. */
	let onTerminal = $state(false)

	onMount(() => {
		const ctx = canvas.getContext('2d')
		if (!ctx) return
		const still = matchMedia('(prefers-reduced-motion: reduce)')
		const rad = (look.angle * Math.PI) / 180
		// The light's axis: a unit vector pointing down and to the right.
		const ax = Math.sin(rad)
		const ay = Math.cos(rad)
		const halfSpread = ((look.spread / 2) * Math.PI) / 180

		let w = 0
		let h = 0
		const { distance, reach } = look
		// Where the light comes from: back along its axis from the corner, far outside the page.
		const ox = -ax * distance
		const oy = -ay * distance
		let tint = '255,255,255'
		let dark = true
		let terminal = false
		type Mote = { d: number; off: number; r: number; vx: number; vy: number; phase: number; speed: number }
		let motes: Mote[] = []

		/** The dust's color as r,g,b: the page's ink. Read again when the theme changes. */
		function readTint() {
			const root = document.documentElement.classList
			dark = root.contains('dark')
			terminal = TERMINAL.some((c) => root.contains(c))
			onTerminal = terminal
			const probe = document.createElement('span')
			probe.style.color = 'var(--lp-ink)'
			probe.style.display = 'none'
			layer.append(probe)
			const m = getComputedStyle(probe).color.match(/[\d.]+/g)
			probe.remove()
			if (m) tint = `${m[0]},${m[1]},${m[2]}`
		}

		/** A mote somewhere in the light: `d` along the axis, `off` across it, as a fraction of the light's half-width. */
		function spawn(anywhere: boolean): Mote {
			const g = (Math.random() + Math.random() + Math.random()) / 1.5 - 1
			return {
				d: distance + reach * (anywhere ? Math.random() : Math.random() * 0.15),
				off: g,
				r: 0.35 + Math.random() * 0.55,
				vx: (Math.random() - 0.5) * 0.05,
				vy: (Math.random() - 0.3) * 0.04,
				phase: Math.random() * Math.PI * 2,
				speed: 0.0004 + Math.random() * 0.0008,
			}
		}

		function size() {
			const box = layer.getBoundingClientRect()
			const dpr = Math.min(devicePixelRatio || 1, 2)
			w = box.width
			h = box.height
			canvas.width = Math.round(w * dpr)
			canvas.height = Math.round(h * dpr)
			ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
			sizeText(dpr)
			const want = Math.min(look.maxDust, Math.round(((w * h) / 100000) * look.density))
			while (motes.length < want) motes.push(spawn(true))
			motes.length = want
		}

		function draw(t: number) {
			ctx!.clearRect(0, 0, w, h)
			for (const m of motes) {
				// Where the mote is: along the axis, then across it, widening with distance like the light.
				const across = m.off * Math.tan(halfSpread) * m.d
				const x = ox + ax * m.d + ay * across
				const y = oy + ay * m.d - ax * across
				// Brightest in the middle of the light, fading at its ends; a slow twinkle as it turns in the light.
				const core = Math.exp(-m.off * m.off * 2.2)
				const past = m.d - distance
				const fall = Math.min(1, Math.max(0, past / (reach * 0.15))) * Math.max(0, 1 - past / reach)
				const glint = 0.55 + 0.45 * Math.sin(t * m.speed * 3 + m.phase)
				const a = 0.6 * core * fall * glint
				if (a < 0.01) continue
				ctx!.fillStyle = `rgba(${tint},${a.toFixed(3)})`
				ctx!.beginPath()
				ctx!.arc(x, y, m.r, 0, Math.PI * 2)
				ctx!.fill()
			}
		}

		// The text vignette: one character a cell, drawn only where the cell is near enough the edges.
		const tctx = text.getContext('2d')!
		type Cell = { x: number; y: number; edge: number; ch: number; flash: number; lum: number }
		let cells: Cell[] = []
		function sizeText(dpr: number) {
			text.width = Math.round(w * dpr)
			text.height = Math.round(h * dpr)
			tctx.setTransform(dpr, 0, 0, dpr, 0, 0)
			cells = []
			// The clear middle: a rounded rectangle over the hero and the top of the demo window.
			const cx = w / 2
			const cy = Math.min(h, innerHeight * 1.1) / 2
			const rx = w / 2
			const ry = cy
			for (let y = TEXT.cellH; y < h; y += TEXT.cellH) {
				for (let x = 0; x < w; x += TEXT.cellW) {
					const dx = Math.abs(x + TEXT.cellW / 2 - cx) / rx
					const dy = Math.abs(y - cy) / ry
					// How near the edge, on a squared-off ellipse, with a little noise so the edge is ragged.
					const r = Math.pow(dx ** 4 + dy ** 4, 0.25) + (Math.random() - 0.5) * 0.12
					// Fainter behind the header's row, so its links stay easy to read.
					// and on a phone, where the text runs nearly to the edges.
					const under = (y < 72 ? 0.45 : 1) * (w < 720 ? 0.6 : 1)
					const edge = under * Math.min(1, Math.max(0, (r - (1 - TEXT.reach)) / TEXT.reach))
					if (edge > 0.02) cells.push({ x, y, edge, ch: Math.floor(Math.random() * TEXT.chars.length), flash: 0, lum: 0.55 + Math.random() * 0.45 })
				}
			}
		}
		function drawText(t: number) {
			tctx.clearRect(0, 0, w, h)
			tctx.font = `${TEXT.cellH * 0.66}px ui-monospace, SFMono-Regular, Menlo, monospace`
			tctx.textBaseline = 'alphabetic'
			for (const c of cells) {
				// A slow swell moving across the grid, so the edges breathe.
				const swell = 0.75 + 0.25 * Math.sin(t * 0.0003 + c.x * 0.004 + c.y * 0.006)
				// Each cell a little brighter or dimmer than its neighbors, the faintest near the middle, none far brighter than the rest.
				const a = TEXT.strength * c.lum * Math.min(1, c.edge * 4) * (0.25 + 0.75 * c.edge) * swell + c.flash * 0.07
				tctx.fillStyle = `rgba(${tint},${Math.min(TEXT.strength * 1.35, a).toFixed(3)})`
				tctx.fillText(TEXT.chars[c.ch], c.x, c.y)
			}
		}
		function stepText(dt: number) {
			const p = (TEXT.change * dt) / 1000
			for (const c of cells) {
				if (c.flash > 0) c.flash = Math.max(0, c.flash - dt / 1800)
				if (Math.random() < p) {
					c.ch = Math.floor(Math.random() * TEXT.chars.length)
					c.flash = c.edge
				}
			}
		}

		let last = 0
		let lastText = 0
		function step(dt: number) {
			for (let i = 0; i < motes.length; i++) {
				const m = motes[i]
				// Drift: a slow sink down the light plus a little wander across it.
				m.d += (0.006 + m.vy) * dt * 0.5
				m.off += Math.sin(m.phase + m.d * 0.01) * m.vx * dt * 0.002
				m.phase += m.speed * dt * 0.3
				if (m.d > distance + reach || Math.abs(m.off) > 1.6) motes[i] = spawn(false)
			}
		}

		let raf = 0
		let onScreen = true
		function frame(now: number) {
			const dt = Math.min(64, last ? now - last : 16)
			last = now
			if (terminal) {
				// Ten frames a second is enough for characters that change slowly.
				if (now - lastText > 100) {
					stepText(lastText ? now - lastText : 100)
					drawText(now)
					lastText = now
				}
			} else {
				step(dt)
				draw(now)
			}
			raf = requestAnimationFrame(frame)
		}
		function run() {
			const go = (dark || terminal) && onScreen && !document.hidden && !still.matches
			if (go && !raf) {
				last = 0
				raf = requestAnimationFrame(frame)
			} else if (!go && raf) {
				cancelAnimationFrame(raf)
				raf = 0
			}
			if (!go) paint(performance.now())
		}
		function paint(now: number) {
			if (terminal) drawText(now)
			else draw(now)
		}

		readTint()
		size()
		run()

		const sizes = new ResizeObserver(() => {
			size()
			if (!raf) paint(performance.now())
		})
		sizes.observe(layer)
		const seen = new IntersectionObserver(([e]) => {
			onScreen = e.isIntersecting
			run()
		})
		seen.observe(layer)
		// A theme change swaps the root's class or its inline colors.
		const themes = new MutationObserver(() => {
			readTint()
			run()
		})
		themes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
		document.addEventListener('visibilitychange', run)
		still.addEventListener('change', run)

		return () => {
			cancelAnimationFrame(raf)
			sizes.disconnect()
			seen.disconnect()
			themes.disconnect()
			document.removeEventListener('visibilitychange', run)
			still.removeEventListener('change', run)
		}
	})
</script>

<div
	class={['rays', onTerminal && 'terminal']}
	bind:this={layer}
	aria-hidden="true"
	style:--ox="{-Math.sin((look.angle * Math.PI) / 180) * look.distance}px"
	style:--oy="{-Math.cos((look.angle * Math.PI) / 180) * look.distance}px"
	style:--distance="{look.distance}px"
	style:--from="{180 - look.angle - look.spread / 2}deg"
	style:--spread="{look.spread}deg"
	style:--strength={look.strength}
	style:--reach="{look.reach}px"
>
	<div class="beam"></div>
	<canvas bind:this={canvas}></canvas>
	<canvas class="text" bind:this={text}></canvas>
</div>

<style>
	.rays {
		position: absolute;
		inset: 0 0 auto;
		z-index: -1;
		height: 1500px;
		overflow: hidden;
		pointer-events: none;
		/* Fades out at the bottom, so the light never ends on an edge. */
		mask-image: linear-gradient(to bottom, #000 55%, transparent);
		transition: opacity 0.6s ease;
	}
	/* Light themes: none; it fades away when the page turns light. */
	:global(:root:not(.dark)) .rays:not(.terminal) {
		opacity: 0;
	}
	.beam,
	canvas {
		transition: opacity 0.6s ease;
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	/* The terminal themes: the text vignette instead of the light and the dust. */
	.text,
	.terminal .beam,
	.terminal canvas:not(.text) {
		opacity: 0;
	}
	.terminal .text {
		opacity: 1;
	}
	/* One soft wedge of light, blurred so it has no edges to read as a shape. */
	.beam {
		background: conic-gradient(
			from var(--from) at var(--ox) var(--oy),
			transparent 0,
			color-mix(in oklab, var(--lp-ink) calc(var(--strength) * 1%), transparent) calc(var(--spread) / 2),
			transparent var(--spread)
		);
		/* The light fades with distance from where it comes in. */
		mask-image: radial-gradient(circle at var(--ox) var(--oy), #000 var(--distance), transparent calc(var(--distance) + var(--reach)));
		filter: blur(48px);
	}
</style>
