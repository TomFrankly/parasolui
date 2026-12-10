import { describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { lazy } from './lazy.svelte'

describe('lazy', () => {
	it('loads once, picks from the module and marks when it is in', async () => {
		const fetch = vi.fn(async () => ({ default: 'code' }))
		const mark = vi.spyOn(performance, 'mark')
		const code = lazy(fetch, 'The code', { pick: (m) => m.default, mark: 'code' })
		expect(code.current).toBeUndefined()
		await Promise.all([code.load(), code.load()])
		expect(fetch).toHaveBeenCalledTimes(1)
		expect(code.current).toBe('code')
		expect(mark).toHaveBeenCalledWith('parasol:code')
	})

	it('keeps a failure until the next load, which tries again', async () => {
		let fail = true
		const fetch = vi.fn(async () => {
			if (fail) throw new Error('offline')
			return 'code'
		})
		const code = lazy(fetch, 'The code')
		await expect(code.load()).rejects.toThrow('offline')
		flushSync()
		expect(code.error).toBeInstanceOf(Error)
		expect(code.reload).toBe(false)
		fail = false
		await expect(code.load()).resolves.toBe('code')
		expect(code.error).toBeUndefined()
		expect(fetch).toHaveBeenCalledTimes(2)
	})

	it('asks for reloading the page once trying again keeps failing', async () => {
		const code = lazy(async () => Promise.reject(new Error('gone')), 'The code')
		for (let i = 0; i < 2; i++) await code.load().catch(() => {})
		expect(code.reload).toBe(false)
		await code.load().catch(() => {})
		expect(code.reload).toBe(true)
	})

	it('reports a failed preload instead of throwing', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		const code = lazy(async () => Promise.reject(new Error('offline')), 'The code')
		code.preload()
		await vi.waitFor(() => expect(log).toHaveBeenCalledWith("The code didn't load", expect.any(Error)))
		log.mockRestore()
	})
})
