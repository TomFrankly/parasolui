// A table and nothing else: ViewHost over a MemorySource. Its rows open as pages, which load the editor then.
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
// `?panels` turns the filter bar off, so Filter and Sort open their panels (later-parts.spec.ts).
const filterBar = !new URLSearchParams(location.search).has('panels')
mount(ViewHost, { target: document.getElementById('app')!, props: { source, view: makeView(fields), filterBar } })
