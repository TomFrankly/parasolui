import { describe, expect, it } from 'vitest'
import { APP_KEY, LOOK_KEY, THEME } from './theme-options'

describe('theme options', () => {
	// Apps served from one origin (one host, or one port used by different apps over time) share
	// localStorage, so each keeps its keys under its own name.
	it('saves every key under the app’s own APP_KEY', () => {
		for (const key of [THEME.key, LOOK_KEY]) expect(key.startsWith(`${APP_KEY}:`)).toBe(true)
	})
})
