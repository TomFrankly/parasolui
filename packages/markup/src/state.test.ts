/** Markup mode's settings and what it keeps between visits (MarkupMode sets these up from its props). */
import { afterEach, describe, expect, it } from 'vitest'
import { configureMarkup, markup, markupConfig, setMarkup } from './state.svelte'

afterEach(() => {
	localStorage.clear()
	configureMarkup({ storageKey: 'parasol-markup', app: '', fence: 'markup-marks' })
})

describe('configureMarkup', () => {
	it('keeps each app’s marks under its own key', () => {
		configureMarkup({ storageKey: 'atlas-markup', app: 'Atlas', fence: 'atlas-marks' })
		expect(markupConfig).toMatchObject({ app: 'Atlas', fence: 'atlas-marks' })
		setMarkup(true)
		expect(JSON.parse(localStorage.getItem('atlas-markup') ?? '{}').on).toBe(true)
		configureMarkup({ storageKey: 'other-markup' })
		expect(markup.on).toBe(false)
		configureMarkup({ storageKey: 'atlas-markup' })
		expect(markup.on).toBe(true)
	})

	it('leaves the source search on by default and can turn it off', () => {
		expect(markupConfig.find).toBe('/__markup/find')
		configureMarkup({ find: null })
		expect(markupConfig.find).toBeNull()
		configureMarkup({ find: '/__markup/find' })
	})
})
