// Property types a person adds from a view: Image where the source can store a picture, and a
// Reference to each kind of thing the app's resolver can link.
import { afterEach, describe, expect, it } from 'vitest'
import { MemorySource } from './sources/memory.svelte'
import { ViewModel } from './view-model.svelte'
import { makeView, setRefResolver, type Field } from './core'
import { addChoices, isChoice } from './parts/field-ui'

const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }]
const rows = [{ id: 'r1', name: 'One' }]
const model = (source = new MemorySource(fields, rows)) => {
	const view = $state(makeView(source.fields, { kind: 'table' }))
	return new ViewModel(source, view)
}

afterEach(() => setRefResolver(null))

describe('the add menus', () => {
	it('offer Image only where the source can store a picture', () => {
		expect(addChoices(undefined, { image: true }).map((c) => c.key)).toContain('image')
		expect(addChoices().map((c) => c.key)).not.toContain('image')
		expect(model().addChoices.map((c) => c.key)).toContain('image')
	})

	it('offer a Reference to each kind the resolver can link, named for it', () => {
		setRefResolver({ resolve: () => null, linkable: () => ['project'], kindInfo: () => ({ label: 'Project' }) })
		const vm = model()
		const ref = vm.addChoices.find((c) => c.key === 'ref:project')!
		expect(ref.label).toBe('Reference to Project')
		expect(ref.slug).toBe('ref-project')
		const id = vm.addProperty(ref)!
		const f = vm.field(id)!
		expect(f.type).toBe('ref')
		expect(f.name).toBe('Project')
		expect(f.refKinds).toEqual(['project'])
		expect(isChoice(ref, f)).toBe(true)
	})

	it('offer no Reference when the resolver names nothing to link', () => {
		setRefResolver({ resolve: () => null })
		expect(model().addChoices.some((c) => c.type === 'ref')).toBe(false)
	})
})
