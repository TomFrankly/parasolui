// A fixed element placed from window pixels lands there inside an embedder's contained frame too.
import { afterEach, describe, expect, it } from 'vitest'
import { fixedAt } from './fixed-place'

afterEach(() => document.body.replaceChildren())

describe('fixedAt', () => {
	it('moves a window box into the contained frame the element is placed against', () => {
		const frame = document.body.appendChild(document.createElement('div'))
		frame.style.contain = 'strict'
		frame.getBoundingClientRect = () => new DOMRect(161, 272, 800, 600)
		const el = frame.appendChild(document.createElement('div'))
		fixedAt(() => ({ left: 661, top: 502, width: 120, height: 30 }))(el)
		expect([el.style.left, el.style.top, el.style.width, el.style.height]).toEqual(['500px', '230px', '120px', '30px'])
	})
	it('leaves window pixels as they are with no frame', () => {
		const el = document.body.appendChild(document.createElement('div'))
		fixedAt(() => ({ left: 661, top: 502 }))(el)
		expect([el.style.left, el.style.top, el.style.width]).toEqual(['661px', '502px', ''])
	})
})
