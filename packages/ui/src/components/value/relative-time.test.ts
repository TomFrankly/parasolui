// RelativeTime (flourish 62): relative words that stay current, cross-fade when they change,
// and give the exact time in a tooltip.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import RelativeTime from './relative-time.svelte'
import ChatMessage from '../../chat/ChatMessage.svelte'
import { exactTime, RELATIVE_TICK_MS, relativeText } from './relative-time'

afterEach(() => {
	cleanup()
	vi.useRealTimers()
})

const NOW = new Date(2026, 10, 24, 16, 12).getTime() // Tue 24 Nov 2026, 4:12 PM
const MIN = 60_000
const ago = (ms: number) => NOW - ms

describe('relativeText', () => {
	it('words a moment by how long ago it was', () => {
		expect(relativeText(ago(10_000), NOW, 'en-US')).toBe('Just now')
		expect(relativeText(ago(MIN), NOW, 'en-US')).toBe('1 minute ago')
		expect(relativeText(ago(5 * MIN), NOW, 'en-US')).toBe('5 minutes ago')
		expect(relativeText(ago(3 * 60 * MIN), NOW, 'en-US')).toBe('3 hours ago')
		expect(relativeText(NOW + 5 * MIN, NOW, 'en-US')).toBe('In 5 minutes')
	})

	it('names yesterday and the last week by day, with the time; older ones by date', () => {
		expect(relativeText(new Date(2026, 10, 23, 16, 12), NOW, 'en-US')).toBe('Yesterday 4:12 PM')
		expect(relativeText(new Date(2026, 10, 20, 9, 0), NOW, 'en-US')).toBe('Friday 9:00 AM')
		expect(relativeText(new Date(2026, 10, 2, 9, 0), NOW, 'en-US')).toBe('Nov 2')
		expect(relativeText(new Date(2025, 10, 2, 9, 0), NOW, 'en-US')).toBe('Nov 2, 2025')
	})

	it('words a whole day without a time, and nothing for a value that isn’t a date', () => {
		expect(relativeText('2026-11-24', NOW, 'en-US')).toBe('Today')
		expect(relativeText('2026-11-23', NOW, 'en-US')).toBe('Yesterday')
		expect(relativeText('2026-11-27', NOW, 'en-US')).toBe('In 3 days')
		expect(relativeText('2026-10-01', NOW, 'en-US')).toBe('Oct 1')
		expect(relativeText('not a date', NOW)).toBe('')
	})

	it('gives the exact time in full', () => {
		expect(exactTime(NOW, 'en-US')).toBe('Tuesday, November 24, 2026 at 4:12 PM')
		expect(exactTime('2026-11-24', 'en-US')).toBe('Tuesday, November 24, 2026')
	})
})

describe('RelativeTime', () => {
	it('moves on by itself, keeping the old words fading out under the new ones', async () => {
		vi.useFakeTimers({ now: NOW })
		const { container } = render(RelativeTime, { value: NOW - 40_000 })
		const time = container.querySelector('time')!
		expect(time.dataset.slot).toBe('relative-time')
		expect(time.getAttribute('datetime')).toBe(new Date(NOW - 40_000).toISOString())
		expect(time.querySelector('.parasol-rel-now')?.textContent).toBe('Just now')
		vi.advanceTimersByTime(RELATIVE_TICK_MS)
		await tick()
		flushSync()
		expect(time.querySelector('.parasol-rel-now')?.textContent).toBe('1 minute ago')
		expect(time.querySelector('.parasol-rel-old')?.textContent).toBe('Just now')
		expect(time.querySelector('.parasol-rel-old')?.getAttribute('aria-hidden')).toBe('true')
		vi.advanceTimersByTime(1000)
		await tick()
		flushSync()
		expect(time.querySelector('.parasol-rel-old')).toBeNull()
	})
})

describe('ChatMessage at', () => {
	it('shows when it was sent from now, in place of a fixed time', () => {
		vi.useFakeTimers({ now: NOW })
		const { container } = render(ChatMessage, { author: 'Ana', at: NOW - 5 * MIN, text: 'Shipped it.' })
		expect(container.querySelector('.chat-msg-head [data-slot="relative-time"]')?.textContent).toContain('5 minutes ago')
	})
})
