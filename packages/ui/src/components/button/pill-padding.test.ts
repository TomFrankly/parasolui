// A pill adds back the width its round ends take, (1 − π/4) × r, to the padding on both
// sides. Action buttons (filled, secondary, destructive, outline) are pills; ghost and link
// buttons keep their rounded-rectangle padding.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buttonVariants } from './button.variants'

const kit = readFileSync(resolve(__dirname, '../../../styles/kit.css'), 'utf8')
const EDGE = 'var(--parasol-pill-edge,0px)'
const TEXT_SIZES = ['xs', 'sm', 'default', 'lg'] as const

describe('Pill padding', () => {
	it('computes the edge from the corner and half the height', () => {
		expect(kit).toContain('--parasol-pill-edge: calc((1 - pi / 4) * min(var(--parasol-pill-r), var(--parasol-pill-half)));')
		// Not inherited, so a pill never widens a part inside it.
		expect(kit).toMatch(/@property --parasol-pill-r \{[^}]*inherits: false/)
		expect(kit).toMatch(/@property --parasol-pill-half \{[^}]*inherits: false/)
	})

	it('adds the edge to both sides of every text size, with or without an icon', () => {
		for (const size of TEXT_SIZES) {
			const classes = buttonVariants({ size, variant: 'default' })!
			expect(classes, size).toMatch(new RegExp(`(^| )px-\\[calc\\(--spacing\\([\\d.]+\\)\\+var\\(--parasol-pill-edge,0px\\)\\)\\]`))
			expect(classes, size).toContain(`has-data-[icon=inline-start]:pl-[calc(`)
			expect(classes, size).toContain(`has-data-[icon=inline-end]:pr-[calc(`)
			expect(classes.match(new RegExp(EDGE.replace(/[()]/g, '\\$&'), 'g'))?.length, size).toBe(3)
			expect(classes, size).toMatch(/\[--parasol-pill-half:--spacing\([\d.]+\)\]/)
		}
	})

	it('is on for action buttons and off for ghost and link buttons', () => {
		for (const variant of ['default', 'secondary', 'destructive', 'outline'] as const) {
			expect(buttonVariants({ variant })!, variant).toContain('[--parasol-pill-r:var(--parasol-action-radius)]')
		}
		for (const variant of ['ghost', 'link'] as const) {
			expect(buttonVariants({ variant })!, variant).not.toContain('--parasol-pill-r')
		}
	})
})
