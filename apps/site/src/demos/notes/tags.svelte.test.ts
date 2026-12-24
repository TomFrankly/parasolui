// Adding a new tag by typing its name, in the Properties pane's picker and in a list row's.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import { PageProperties } from '@parasolui/views'
import { store } from './store.svelte'
import { noteTags } from './tags.svelte'

const labels = (note: string) => (store.notes.find((n) => n.id === note)?.tags ?? []).map((id) => store.tags.find((t) => t.id === id)?.label)

beforeAll(() => noteTags.sync())
afterEach(cleanup)

describe('a new tag', () => {
	it('is added from the Properties pane, to the note and to the tags', async () => {
		const note = store.notes[0].id
		const had = labels(note)
		render(PageProperties, { vm: noteTags.vm, id: note, fields: [noteTags.field] })
		await fireEvent.click(screen.getByTestId('page-prop-tags'))
		await tick()
		const field = screen.getByTestId('choice-editor').querySelector('input')!
		await fireEvent.input(field, { target: { value: 'From the pane' } })
		await fireEvent.keyDown(field, { key: 'Enter' })
		await tick()
		expect(labels(note)).toEqual([...had, 'From the pane'])
		expect(store.tags.map((t) => t.label)).toContain('From the pane')
	})
	it('is added from a list row’s picker, beside the tags the note has, whatever their names hold', () => {
		const note = store.notes.find((n) => !n.tags?.length)!.id
		noteTags.add(note, 'Home, garden')
		noteTags.add(note, 'Later')
		expect(labels(note)).toEqual(['Home, garden', 'Later'])
	})
})
