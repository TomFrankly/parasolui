import { describe, expect, it } from 'vitest'
import { PLANNED, dayFrom, planVisits } from './visits'

const rowsOf = () => Array.from({ length: 150 }, (_, i): { id: string; values: Record<string, unknown> } => ({ id: `r${i}`, values: { name: `Row ${i}` } }))

describe('planVisits', () => {
	it('dates the first rows from last month through the next three, counted from today', () => {
		const today = new Date(2031, 6, 15)
		const rows = rowsOf()
		planVisits(rows, today)
		const days = rows.map((r) => r.values.visit as string | undefined)
		expect(days.filter(Boolean)).toHaveLength(PLANNED)
		expect(days[PLANNED]).toBeUndefined()
		const months = new Set(days.filter(Boolean).map((d) => d!.slice(0, 7)))
		for (const m of ['2031-06', '2031-07', '2031-08', '2031-09', '2031-10']) expect(months).toContain(m)
	})


	it('counts days across a month and a year', () => {
		expect(dayFrom(new Date(2030, 11, 31), 1)).toBe('2031-01-01')
		expect(dayFrom(new Date(2031, 2, 1), -1)).toBe('2031-02-28')
	})
})
