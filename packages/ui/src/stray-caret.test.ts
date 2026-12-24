// A field's caret goes with the field (stray-caret.ts); selected text and a caret placed since stay.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installStrayCaret } from './stray-caret'

let uninstall = () => {}
beforeEach(() => {
	document.body.innerHTML = '<button id="open">Open</button><p id="text">Some words</p><div id="note" contenteditable="true">A note<span id="in-note"></span></div><input id="other" /><div id="layer"><div id="pop"><input id="field" /></div></div>'
	vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36')
	uninstall = installStrayCaret(document)
})
afterEach(() => {
	uninstall()
	vi.restoreAllMocks()
	getSelection()!.removeAllRanges()
})
const $ = (id: string) => document.getElementById(id)!
const later = () => new Promise((r) => setTimeout(r))
const caret = () => {
	const s = getSelection()!
	return s.rangeCount ? `${(s.anchorNode as Element).id ?? s.anchorNode!.nodeName}@${s.anchorOffset}` : 'none'
}
/** Focus from a field to a button, as a browser does it: the caret stays in the field, which is its place in its parent. */
const leaveField = async (field = $('field')) => {
	field.focus()
	$('open').focus()
	getSelection()!.collapse(field.parentNode, [...field.parentNode!.childNodes].indexOf(field))
	await later()
}

describe('installStrayCaret', () => {
	it.each(['field', 'pop', 'layer'])('drops the caret once the %s is taken away', async (gone) => {
		await leaveField()
		expect(caret()).toBe('pop@0')
		$(gone).remove()
		await later()
		expect(caret()).toBe('none')
	})

	it('drops it when the field goes with the focus still in it', async () => {
		const field = $('field')
		field.focus()
		getSelection()!.collapse($('pop'), 0)
		await later()
		// A browser takes the focus from it first, then the field from the page.
		field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
		$('pop').remove()
		await later()
		expect(caret()).toBe('none')
	})

	it('follows a field that is moved, then taken away', async () => {
		await leaveField()
		document.body.append($('pop'))
		await later()
		$('layer').remove()
		await later()
		expect(caret()).not.toBe('none')
		$('pop').remove()
		await later()
		expect(caret()).toBe('none')
	})

	it('leaves a caret in the next field', async () => {
		await leaveField()
		$('other').focus()
		$('pop').remove()
		await later()
		expect(caret()).not.toBe('none')
	})

	it('leaves a caret placed since, and selected text', async () => {
		await leaveField()
		getSelection()!.collapse($('text'), 0)
		await later()
		$('pop').remove()
		await later()
		expect(caret()).toBe('text@0')

		$('layer').innerHTML = '<input id="field" />'
		await leaveField()
		getSelection()!.selectAllChildren($('text'))
		$('field').remove()
		await later()
		expect(String(getSelection())).toBe('Some words')
	})

	it('leaves the caret of a field inside a note in the note', async () => {
		$('in-note').innerHTML = '<input id="cell" />'
		await leaveField($('cell'))
		$('cell').remove()
		await later()
		expect(caret()).toBe('in-note@0')
	})

	it('puts it back for a press with Shift, which selects from there, until another field has had the focus', async () => {
		const press = (shiftKey: boolean) => $('text').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, shiftKey }))
		await leaveField()
		$('pop').remove()
		await later()
		press(false)
		expect(caret()).toBe('none')
		press(true)
		expect(caret()).toBe('layer@0')

		$('other').focus()
		getSelection()!.removeAllRanges()
		press(true)
		expect(caret()).toBe('none')
	})

	it('leaves other browsers alone', async () => {
		uninstall()
		vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Version/26.0 Safari/605.1.15')
		uninstall = installStrayCaret(document)
		await leaveField()
		$('pop').remove()
		await later()
		expect(caret()).toBe('layer@0')
	})

	it('does nothing once uninstalled', async () => {
		uninstall()
		await leaveField()
		$('pop').remove()
		await later()
		expect(caret()).toBe('layer@0')
	})
})
