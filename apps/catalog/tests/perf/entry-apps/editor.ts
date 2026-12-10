// The page editor and nothing else.
import { mount } from 'svelte'
import { PageEditor } from '@parasolui/editor'
import './editor.css'

const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A page.' }] }] }
mount(PageEditor, { target: document.getElementById('app')!, props: { doc } })
