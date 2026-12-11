import { describe, expect, it } from 'vitest'
import { PLANNED, dayFrom, withVisits } from './visits'

const rows = Array.from({ length: 150 }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}` } }))

describe('withVisits', () => {
	it('dates the first rows from last month through the next three, counted from today', () => {
		const today = new Date(2031, 6, 15)
		const days = withVisits(rows, today).map((r) => r.values.visit as string | undefined)
		expect(days.filter(Boolean)).toHaveLength(PLANNED)
		expect(days[PLANNED]).toBeUndefined()
		const months = new Set(days.filter(Boolean).map((d) => d!.slice(0, 7)))
		for (const m of ['2031-06', '2031-07', '2031-08', '2031-09', '2031-10']) expect(months).toContain(m)
	})

	it('keeps the rows as they were', () => {
		expect(withVisits(rows)[0].values.name).toBe('Row 0')
		expect(rows[0].values).not.toHaveProperty('visit')
	})

	it('counts days across a month and a year', () => {
		expect(dayFrom(new Date(2030, 11, 31), 1)).toBe('2031-01-01')
		expect(dayFrom(new Date(2031, 2, 1), -1)).toBe('2031-02-28')
	})
})
