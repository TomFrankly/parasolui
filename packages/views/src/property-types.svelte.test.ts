// Property types a person adds from a view: Image where the source can store a picture, and a
// Reference to each kind of thing the app's resolver can link.
import { afterEach, describe, expect, it } from 'vitest'
import { MemorySource } from './sources/memory.svelte'
import { ViewModel } from './view-model.svelte'
import { groupable, isEmail, makeView, setRefResolver, telHref, TYPES, type Field } from './core'
import { addChoices, isChoice } from './parts/field-ui'

const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }]
const rows = [{ id: 'r1', values: { name: 'One' } }]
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

describe('Email and Phone', () => {
	it('are in the add menus, and test and sort as text', () => {
		const keys = addChoices().map((c) => c.key)
		expect(keys).toContain('email')
		expect(keys).toContain('phone')
		const f: Field = { id: 'e', name: 'Email', type: 'email' }
		expect(TYPES.email.ops.find((o) => o.id === 'contains')!.test('Ada@Example.com', 'example', f)).toBe(true)
		expect(TYPES.email.compare('b@x.io', 'a@x.io', f)).toBeGreaterThan(0)
	})

	it('read an address as an email, and keep text that isn’t one', () => {
		expect(isEmail('ada@example.com')).toBe(true)
		expect(isEmail(' ada@example.co.uk ')).toBe(true)
		for (const bad of ['ada', 'ada@', 'ada@example', '@example.com', 'a b@example.com']) expect(isEmail(bad)).toBe(false)
		expect(TYPES.email.parse('not an address', { id: 'e', name: 'Email', type: 'email' }).value).toBe('not an address')
	})

	it('call a phone number by its digits, kept as typed', () => {
		expect(telHref('+1 (555) 010-2030')).toBe('tel:+15550102030')
		expect(telHref('020 7946 0000 ext. 12')).toBe('tel:02079460000')
		expect(telHref('call me')).toBeNull()
		expect(telHref('12')).toBeNull()
		expect(TYPES.phone.parse(' (555) 010-2030 ', { id: 'p', name: 'Phone', type: 'phone' }).value).toBe('(555) 010-2030')
	})

	it('aren’t offered to group by', () => {
		expect(groupable({ id: 'e', name: 'Email', type: 'email' })).toBe(false)
		expect(groupable({ id: 'p', name: 'Phone', type: 'phone' })).toBe(false)
	})
})
