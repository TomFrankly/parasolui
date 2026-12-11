// A table filled from a file of rows in parts (loadRows), as an app with a big collection would:
// `?src=<url>&total=<rows>`, `sort=-seen` (or `name`) to sort it, `q=<text>` to search it, `group=<field>` to group it and
// `kind=list` (or `board`) for another layout, `sub=<field>` to sub-group a board, `limit=<n>` for a
// load limit (Load more), `fold=<key>,<key>` to collapse those groups, and `once=1` to put every row
// in at once, as against in parts.
// tests/load-rows.spec.ts times it; `window.__loaded` resolves with the rows' count when the last part is in.
import { mount } from 'svelte'
import { ViewHost, MemorySource } from '@parasolui/views'
import { makeView, type Field } from '@parasolui/views/core'
import { loadRows } from '@parasolui/views/load-rows'
import type { MemoryRow } from '@parasolui/views'
import './table.css'

const q = new URLSearchParams(location.search)
const TYPES = ['wood', 'clay', 'glass', 'wool', 'paper', 'silk', 'gold', 'bronze']
const fields: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'no', name: 'No.', type: 'number' },
	{ id: 'type', name: 'Medium', type: 'multi', options: TYPES.map((t) => ({ id: t, label: t[0].toUpperCase() + t.slice(1) })) },
	{ id: 'gen', name: 'Century', type: 'choice', options: [1, 2, 3, 4, 5].map((g) => ({ id: `g${g}`, label: `${13 + g}00s` })) },
	...['Height', 'Width', 'Depth', 'Weight', 'Views', 'Loans'].map((name, i): Field => ({ id: `s${i}`, name, type: 'number' })),
	{ id: 'seen', name: 'Seen', type: 'date' },
	{ id: 'favorite', name: 'Favorite', type: 'checkbox' },
	// A relation: each work links to one or two makers (refs by id, named by their ids here).
	{ id: 'makers', name: 'Makers', type: 'ref', many: true },
]
const source = new MemorySource(fields)
source.can = { ...source.can, addRow: false }
const sort = q.get('sort')
const group = q.get('group')
const sub = q.get('sub')
const limit = Number(q.get('limit')) || undefined
const view = makeView(fields, { name: 'All', kind: (q.get('kind') as 'list' | 'board' | null) ?? 'table', group: group ? { field: group, collapsed: q.get('fold')?.split(',') ?? [] } : null, ...(sub ? { subgroup: { field: sub, collapsed: [] } } : {}), ...(limit ? { loadLimit: limit } : {}), search: q.get('q') ?? '', sorts: sort ? [{ field: sort.replace(/^-/, ''), dir: sort.startsWith('-') ? 'desc' : 'asc' }] : [] })
mount(ViewHost, { target: document.getElementById('app')!, props: { source, view } })
const url = q.get('src') ?? 'rows.ndjson'
/** Every row read on the page and put in with one call: what loading in parts is measured against. */
async function once(): Promise<number> {
	source.loading = true
	const text = await (await fetch(url)).text()
	const rows = text.split('\n').filter(Boolean).map((line) => JSON.parse(line) as MemoryRow)
	source.put(rows)
	source.loading = false
	return rows.length
}
;(window as unknown as { __loaded: Promise<number> }).__loaded = q.get('once') ? once() : loadRows(source, { url, rows: Number(q.get('total')) || undefined })
