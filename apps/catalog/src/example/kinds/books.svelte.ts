/**
 * The field kinds example's data: a shelf of library books, and what its Renew button does. The
 * button's cell (RenewCell) is given the row's id and calls `renew` here, as an app's own cell
 * would call into the app's store.
 */
import { MemorySource } from '@parasolui/views'
import { dayOf, type Field } from '@parasolui/views/core'
import { day } from './due'

export const FIELDS: Field[] = [
	{ id: 'title', name: 'Title', type: 'text', primary: true },
	{ id: 'status', name: 'Status', type: 'choice', kind: 'status', options: [{ id: 'todo', label: 'Not started', hue: 'gray' }, { id: 'doing', label: 'In progress', hue: 'blue' }, { id: 'done', label: 'Done', hue: 'green' }] },
	{ id: 'rating', name: 'Rating', type: 'number', kind: 'rating' },
	{ id: 'due', name: 'Due back', type: 'date', kind: 'due' },
	{ id: 'renew', name: 'Renew', type: 'text', kind: 'button', readOnly: true, description: 'Two more weeks from the day it is due' },
	{ id: 'pages', name: 'Pages', type: 'number' },
]

const BOOKS: [string, string, number | null, number | null, number][] = [
	['The Left Hand of Darkness', 'done', 5, -1, 304],
	['Piranesi', 'doing', 4, 0, 272],
	['A Wizard of Earthsea', 'done', 4, 1, 205],
	['The Dispossessed', 'todo', null, 9, 387],
	['Annihilation', 'doing', 3, 3, 195],
	['Kindred', 'todo', null, null, 264],
]
export const rows = () => BOOKS.map(([title, status, rating, due, pages], i) => ({ id: `b${i + 1}`, values: { title, status, rating, due: due === null ? null : day(due), pages } }))

export const books = new MemorySource(structuredClone(FIELDS), rows())

/** Renew: two more weeks from the day the book is due (from today, with no date). One undo step. */
export function renew(row: string) {
	const due = dayOf(books.cell(row, 'due').value)
	const from = due ? new Date(`${due}T00:00`) : new Date()
	from.setDate(from.getDate() + 14)
	const pad = (n: number) => String(n).padStart(2, '0')
	books.write([{ row, field: 'due', value: `${from.getFullYear()}-${pad(from.getMonth() + 1)}-${pad(from.getDate())}` }], 'Renew')
}
