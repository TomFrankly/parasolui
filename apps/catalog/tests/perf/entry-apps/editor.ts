// The page editor and nothing else.
import { mount } from 'svelte'
import { PageEditor } from '@parasolui/editor'
import './editor.css'

// With a code block, so the highlighter and its grammar count in the budget.
const doc = {
	type: 'doc',
	content: [
		{ type: 'paragraph', content: [{ type: 'text', text: 'A page.' }] },
		{ type: 'code_block', attrs: { language: 'ts' }, content: [{ type: 'text', text: 'const answer: number = 42' }] },
	],
}
mount(PageEditor, { target: document.getElementById('app')!, props: { doc } })
