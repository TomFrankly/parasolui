// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { paneEnd } from './pane-end'

const tick = () => new Promise((r) => setTimeout(r))
/** An element with sizes, as jsdom does no layout. `tall` is its content's height. */
function sized(el: HTMLElement, width: number, tall = 100) {
	const size = { width, tall }
	Object.defineProperties(el, {
		offsetWidth: { get: () => size.width },
		clientWidth: { get: () => size.width },
		clientHeight: { get: () => 100 },
		scrollHeight: { get: () => size.tall },
	})
	return size
}
/** A row of two panes; the first holds a header and a scroller in a wrapper. */
function panes() {
	document.body.innerHTML = '<div id="row"><section id="pane"><header></header><div id="wrap"><div id="list"></div><div id="other"></div></div></section><section id="beside"></section></div>'
	const at = (id: string) => document.getElementById(id)!
	sized(at('row'), 800)
	for (const id of ['pane', 'wrap']) sized(at(id), 300)
	return { at, list: sized(at('list'), 300), other: sized(at('other'), 300) }
}
const end = (id: string) => document.getElementById(id)!.getAttribute('data-pane-end')

afterEach(() => (document.body.innerHTML = ''))

describe('paneEnd', () => {
	it('marks the pane the scroller fills, not the row of panes, and follows what it holds', async () => {
		const { at, list } = panes()
		const stop = paneEnd()(at('list'))
		expect([end('pane'), end('list'), end('row'), end('beside')]).toEqual(['even', 'even', null, null])
		list.tall = 400
		at('list').append(document.createElement('p'))
		await tick()
		expect([end('pane'), end('list')]).toEqual(['bar', 'bar'])
		list.tall = 80
		at('list').firstChild!.remove()
		await tick()
		expect([end('pane'), end('list')]).toEqual(['even', 'even'])
		stop()
		expect([end('pane'), end('list')]).toEqual([null, null])
	})
	it('two scrollers in one pane: even only while neither scrolls', () => {
		const { at, other } = panes()
		other.tall = 400
		const stopList = paneEnd()(at('list'))
		const stopOther = paneEnd()(at('other'))
		expect([end('pane'), end('list'), end('other')]).toEqual(['bar', 'bar', 'bar'])
		stopOther()
		expect([end('pane'), end('list'), end('other')]).toEqual(['even', 'even', null])
		stopList()
	})
	it('stops inside another scroller, whose room is its own', () => {
		const { at } = panes()
		at('pane').style.overflowY = 'auto'
		const stop = paneEnd()(at('list'))
		expect([end('pane'), end('wrap')]).toEqual([null, 'even'])
		stop()
	})
})
