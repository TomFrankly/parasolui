// A filter tests each distinct value once and reads what it's compared with once (core/rules). The
// same answers as the operator's own test, for every type's every operator, in several time zones.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemorySource } from '../sources/memory.svelte'
import { utcMoment } from './iso'
import { runQuery } from './query'
import { RELATIVE_DAYS, RELATIVE_SPANS } from './relative-dates'
import { isEmpty, TYPES } from './types'
import { makeView } from './view'
import type { Field, FieldType, Value } from './model'

const options = [{ id: 'a', label: 'A', group: 'g' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C', group: 'g' }]
const optionGroups = [{ id: 'g', label: 'G' }]
const zone = process.env.TZ
afterEach(() => {
	vi.useRealTimers()
	if (zone === undefined) delete process.env.TZ
	else process.env.TZ = zone
})

/** Moments round midnight, round a change of the clocks and at the ends of the calendar, and texts that are almost dates. */
const DATES: Value[] = [null, '', 'soon', 0, 5, '2026-02-30', '2026-13-01', '0099-01-01', '0999-12-31T23:59:59Z', '1000-01-01T00:00:00Z', '9999-12-31T23:59:59.999Z', '+012026-01-01T00:00:00.000Z', '2026-03-08', '2026-03-08T00:30', '2026-03-08T23:30:00+14:00', '2026-02-31T00:00:00Z', '2026-03-08T24:00:00Z', '2026-3-8']
for (const day of ['2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10', '2026-10-31', '2026-11-01', '2026-11-02', '2024-02-29'])
	for (const time of ['00:00:00Z', '03:59:59.999Z', '04:00:00.000Z', '09:59Z', '10:00:00Z', '13:29:59Z', '18:30:00.5Z', '23:59:59.99Z']) DATES.push(`${day}T${time}`)

const VALUES: Partial<Record<FieldType, Value[]>> = {
	text: [null, '', 'Ann', 'ANN b', 'été', 'İstanbul', 'ß', ' ', 'a\u0000b', 0, -0, 12, true],
	number: [null, 0, -0, 1, 2.5, -3, 1e21, NaN, Infinity, 'ten', '2', ''],
	date: DATES,
	checkbox: [null, true, false, 'true', 0],
	choice: [null, '', 'a', 'b', 'c', 'gone', 7],
	multi: [null, [], ['a'], ['b'], ['a', 'c'], ['b', 'a'], ['gone'], 'a', ''],
}
const WANTS: Partial<Record<FieldType, Value[]>> = {
	text: ['a', 'ANN', 'é', 'i', 'ss', ' ', '\u0000', '12'],
	number: [0, -0, 1, 2.5, '2', NaN],
	date: [...RELATIVE_DAYS, ...RELATIVE_SPANS].map((x) => x.value as Value).concat(['2026-03-08', '2026-03-08T04:30:00Z', '2026-02-30', 'soon', '2026-03-07..2026-03-09', '2026-03-09..2026-03-07', '..2026-03-08', '2026-03-08..', 'past:2:week', 'next:10:day']),
	checkbox: [null],
	choice: ['a', ['a', 'b'] as Value, 'group:g', ['group:g', 'b'] as Value, 'gone', 'group:gone'],
	multi: ['a', ['a', 'b'] as Value, 'group:g', 'gone'],
}

describe('a rule', () => {
	it.each(['UTC', 'America/New_York', 'Asia/Kolkata', 'Pacific/Kiritimati', 'Australia/Lord_Howe'])('says what its operator says of each value (%s)', (tz) => {
		process.env.TZ = tz
		for (const now of ['2026-03-08T06:59:59Z', '2026-03-08T07:00:01Z', '2026-11-01T05:30:00Z']) {
			vi.useFakeTimers({ now: new Date(now), toFake: ['Date'] })
			for (const [type, values] of Object.entries(VALUES) as [FieldType, Value[]][]) {
				const f: Field = { id: 'v', name: 'V', type, ...(type === 'choice' || type === 'multi' ? { options, optionGroups } : {}) }
				// Each value twice, so what's kept of the first is what the second gets.
				const rows = [...values, ...values].map((v, i) => ({ id: `r${i}`, values: { v } }))
				const s = new MemorySource([{ id: 'name', name: 'Name', type: 'text', primary: true }, f], rows, { raw: true })
				for (const op of TYPES[type].ops)
					for (const want of op.arg ? WANTS[type]! : [null]) {
						const view = makeView(s.fields, { filters: [{ id: 'f', field: 'v', op: op.id, value: want }] })
						const passes = op.arg && isEmpty(want) ? rows : rows.filter((r) => op.test(r.values.v, want, f))
						const said = runQuery(s, view).rows
						if (said.length !== passes.length || said.some((r, i) => r !== passes[i].id)) expect(said.map((r) => s.cell(r, 'v').value), `${type} ${op.id} ${JSON.stringify(want)}`).toEqual(passes.map((r) => r.values.v))
					}
			}
			vi.useRealTimers()
		}
	})

	it('reads “Today” again when the day turns, and an option’s group when it moves', () => {
		vi.useFakeTimers({ now: new Date('2026-03-08T12:00:00'), toFake: ['Date'] })
		const s = new MemorySource(
			[{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'day', name: 'Day', type: 'date' }, { id: 'kind', name: 'Kind', type: 'choice', options: structuredClone(options), optionGroups }],
			['2026-03-07', '2026-03-08', '2026-03-09'].map((day, i) => ({ id: day, values: { day, kind: 'abc'[i] } })),
			{ raw: true },
		)
		const today = makeView(s.fields, { filters: [{ id: 'f', field: 'day', op: 'is', value: 'today' }] })
		const group = makeView(s.fields, { filters: [{ id: 'f', field: 'kind', op: 'is', value: 'group:g' }] })
		expect([runQuery(s, today).rows, runQuery(s, group).rows]).toEqual([['2026-03-08'], ['2026-03-07', '2026-03-09']])
		vi.setSystemTime(new Date('2026-03-09T00:00:01'))
		delete s.fields[2].options![0].group
		expect([runQuery(s, today).rows, runQuery(s, group).rows]).toEqual([['2026-03-09'], ['2026-03-09']])
	})
})

describe('utcMoment', () => {
	it('is the moment Date reads, or leaves the text to it', () => {
		let seed = 7
		const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647), seed % n)
		const pad = (n: number, w = 2) => String(n).padStart(w, '0')
		let read = 0
		for (let i = 0; i < 20_000; i++) {
			const day = `${pad(rnd(9) ? 1960 + rnd(100) : rnd(10_000), 4)}-${pad(1 + rnd(13))}-${pad(1 + rnd(32))}`
			const time = `${pad(rnd(25))}:${pad(rnd(61))}`
			const rest = ['', `:${pad(rnd(61))}`, `:${pad(rnd(60))}.${rnd(10)}`, `:${pad(rnd(60))}.${pad(rnd(100))}`, `:${pad(rnd(60))}.${pad(rnd(1000), 3)}`, `:${pad(rnd(60))}.1234`, ':5', ':'][rnd(8)]
			let s = `${day}T${time}${rest}${['Z', 'Z', 'Z', '', '+01:00'][rnd(5)]}`
			// A character put in, taken out or changed.
			if (!rnd(4)) s = s.slice(0, rnd(s.length)) + ['', ' ', '0', '-', 'Z'][rnd(5)] + s.slice(rnd(s.length))
			const t = utcMoment(s)
			if (Number.isNaN(t)) continue
			read++
			expect(t, s).toBe(Date.parse(s))
		}
		expect(read).toBeGreaterThan(3000)
		expect(utcMoment('2026-03-08T09:59:07.120Z')).toBe(Date.UTC(2026, 2, 8, 9, 59, 7, 120))
	})
})
