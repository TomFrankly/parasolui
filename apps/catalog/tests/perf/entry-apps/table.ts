// A table and nothing else: ViewHost over a MemorySource, the window wide. Its rows open in the side peek (a full page in a phone's window), which loads the editor then.
import { mount } from 'svelte'
import { ViewHost, MemorySource } from '@parasolui/views'
import { makeView, type Field } from '@parasolui/views/core'
import './table.css'

const fields: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'count', name: 'Count', type: 'number' },
]
const rows = Array.from({ length: 200 }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i + 1}`, count: i } }))
const source = new MemorySource(fields, rows)
// For later-parts.spec.ts: `?panels` turns the filter bar off, so Filter and Sort open their panels;
// `?preload=use` fetches nothing ahead of use; `?modal` opens rows in a modal, `?center` in the
// center peek.
const query = new URLSearchParams(location.search)
const filterBar = !query.has('panels')
const preload = query.get('preload') === 'use' ? 'use' : 'idle'
const rowIn = query.has('modal') ? 'modal' : 'pane'
const view = { ...makeView(fields), ...(query.has('center') ? { openIn: 'center' as const } : {}) }
mount(ViewHost, { target: document.getElementById('app')!, props: { source, view, filterBar, preload, rowIn, importCSV: true } })
