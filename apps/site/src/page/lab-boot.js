/*
 * The Look lab's first step (dev only): the dev server writes this file into the page's <head>
 * (vite.config.ts, `lab()`), so the looks picked in the lab are on <html> before the first paint
 * and a reload doesn't flash. It puts each choice on <html> as an attribute (lab.css styles them)
 * and draws the alpha masks the dithered hero backgrounds need, only for the one picked. The lab's
 * panel (LookLab.svelte) calls the same `apply` through `window.parasolLab`.
 */
;(() => {
	const KEY = 'parasolui-site:look-lab'
	/** Each choice's attribute on <html>. Tactility and raised edges are the kit's own attributes. */
	const ATTRS = {
		hero: 'data-lab-hero',
		strength: 'data-lab-strength',
		tact: 'data-parasol-tact',
		edge: 'data-parasol-raised-edge',
		rim: 'data-lab-rim',
		keycaps: 'data-lab-keycaps',
		tactSwitch: 'data-lab-tact-switch',
		head: 'data-lab-head',
		window: 'data-lab-window',
		labels: 'data-lab-labels',
		bands: 'data-lab-bands',
		bento: 'data-lab-bento',
		reveal: 'data-lab-reveal',
		cards: 'data-lab-cards',
		compare: 'data-lab-compare',
	}

	// The masks: alpha only, so the theme's colors fill them. A 4 × 4 ordered (Bayer) dither, as the kit's band.
	const BAYER = [
		[0, 8, 2, 10],
		[12, 4, 14, 6],
		[3, 11, 1, 9],
		[15, 7, 13, 5],
	]
	const W = 1280
	const H = 720
	function canvas(draw) {
		const c = document.createElement('canvas')
		c.width = W
		c.height = H
		const g = c.getContext('2d')
		g.fillStyle = '#000' // palette-data: an alpha mask; only its opacity is used
		draw(g)
		return `url(${c.toDataURL('image/png')})`
	}
	function dither(g, px, value) {
		for (let y = 0; y < H; y += px)
			for (let x = 0; x < W; x += px) {
				const v = Math.max(0, Math.min(1, value(x + px / 2, y + px / 2)))
				if (v * 16 > BAYER[(y / px) % 4][(x / px) % 4] + 0.5) g.fillRect(x, y, px, px)
			}
	}
	let seed = 7
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
	const ICONS = [
		'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
		'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
		'<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>',
		'<path d="M18 7V4H6l6 8-6 8h12v-3"/>',
		'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
		'<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z"/>',
	]
	const MASKS = {
		// 7 and 12: an ellipse of dots from the top center.
		dglow: () =>
			canvas((g) =>
				dither(g, 4, (x, y) => {
					const dx = (x - 640) / 720
					const dy = (y - 20) / 600
					return 1.05 - Math.sqrt(dx * dx + dy * dy) * 1.1
				}),
			),
		// 8: round dots on a 12-pixel grid, biggest at the top right.
		half: () =>
			canvas((g) => {
				for (let y = 6; y < H; y += 12)
					for (let x = 6 + ((y / 12) % 2) * 6; x < W; x += 12) {
						const dx = (x - 1100) / 900
						const dy = (y - 40) / 640
						const v = 1 - Math.sqrt(dx * dx + dy * dy)
						if (v > 0.03) {
							g.beginPath()
							g.arc(x, y, 5.6 * Math.sqrt(v), 0, 7)
							g.fill()
						}
					}
			}),
		// 9: a striped half sun, and the dithered horizon it rises from.
		sun: () =>
			canvas((g) => {
				const cx = 1010
				const cy = 424
				const r = 230
				g.beginPath()
				g.arc(cx, cy, r, Math.PI, 0)
				g.fill()
				g.globalCompositeOperation = 'destination-out'
				let y = cy - 120
				let gap = 3
				while (y < cy) {
					g.fillRect(cx - r, y, 2 * r, gap)
					y += gap + 14 - gap * 1.1
					gap += 2.2
				}
			}),
		horizon: () => canvas((g) => dither(g, 4, (_x, y) => (y < 424 ? 1 - (424 - y) / 190 : 1 - (y - 424) / 260))),
		// 10: random pixels, thinning out downward.
		dissolve: () =>
			canvas((g) => {
				seed = 7
				for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) if (random() < Math.pow(1 - y / 700, 1.6)) g.fillRect(x, y, 4, 4)
			}),
		// 11: the page's own icons as a tile.
		icons: () => {
			const tile = ICONS.map((p, i) => `<g transform="translate(${20 + (i % 3) * 64 + (Math.floor(i / 3) % 2) * 32} ${20 + Math.floor(i / 3) * 64}) rotate(${((i * 23) % 30) - 15} 12 12)">${p}</g>`).join('')
			const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="128" fill="none" stroke="#000" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${tile}</svg>` // palette-data: a mask; only its opacity is used
			return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
		},
	}
	/** The masks each hero background needs. */
	const NEEDS = { dglow: ['dglow'], retro: ['dglow'], half: ['half'], sun: ['sun', 'horizon'], dissolve: ['dissolve'], icons: ['icons'] }
	const drawn = new Set()

	function apply(state) {
		const root = document.documentElement
		for (const [key, attr] of Object.entries(ATTRS)) {
			const v = state[key]
			if (v === true) root.setAttribute(attr, 'on')
			else if (typeof v === 'string' && v && v !== 'off' && v !== 'none') root.setAttribute(attr, v)
			else root.removeAttribute(attr)
		}
		for (const name of NEEDS[state.hero] ?? []) {
			if (drawn.has(name)) continue
			drawn.add(name)
			root.style.setProperty(`--lab-m-${name}`, MASKS[name]())
		}
	}

	window.parasolLab = { KEY, apply }
	try {
		apply(JSON.parse(localStorage.getItem(KEY) || '{}'))
	} catch {
		// A broken or missing entry: the page as it ships.
	}
})()
