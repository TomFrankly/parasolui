import { expect, it } from 'vitest'
import { linked } from './links'

const links = (t: string) => linked(t).flatMap((p) => (p.href ? [p.href] : []))

it('links web addresses, leaving the punctuation round them as text', () => {
	expect(links('See https://example.com/a?b=1, (http://example.com/x_(y)) and https://example.com.')).toEqual(['https://example.com/a?b=1', 'http://example.com/x_(y)', 'https://example.com/'])
	const text = 'Go to https://example.com/help (it’s short).'
	expect(linked(text).map((p) => p.text).join('')).toBe(text)
})
it('links nothing but http and https', () => {
	expect(links('javascript:alert(1) data:text/html,x www.example.com https://')).toEqual([])
	expect(linked('')).toEqual([])
})
