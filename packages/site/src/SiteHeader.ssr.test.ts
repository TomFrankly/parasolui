// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { render } from 'svelte/server'
import SiteHeader from './SiteHeader.svelte'

describe('SiteHeader on the server', () => {
	it('renders with no script, so a prerendered page shows it', () => {
		const { body } = render(SiteHeader, { props: { home: '/', logo: '/favicon.svg', links: [{ label: 'Catalog', href: '/catalog/' }] } })
		expect(body).toContain('parasol-site-header')
		expect(body).toContain('>Catalog</a>')
	})
})
