/**
 * A property's settings as text (./columns settingsKey), for one that is Svelte state: written out
 * once, and again only when one of its settings changes. A choice with a few hundred options is a
 * long text, and a view asks for it on every query.
 */
import type { Field } from './model'

const kept = new WeakMap<Field, Settings>()
/** Each copy's text, as nothing changes a copy: '' until it's asked for. */
const texts = new WeakMap<Field, string>()

const ODD = Symbol()
/** Objects seen to have no getter. $state refuses one given later. */
const simple = new WeakSet<object>()
/**
 * A plain copy of settings, each signal in them read once; ODD when a part can change with no signal
 * (a class's instance, a getter, an object with no prototype, which $state leaves as it is).
 */
function copyOf(v: unknown): unknown {
	if (typeof v !== 'object' || v === null) return v
	const list = Array.isArray(v)
	if (!list && Object.getPrototypeOf(v) !== Object.prototype) return ODD
	const keys = Object.keys(v)
	if (!simple.has(v)) {
		if (keys.some((k) => Object.getOwnPropertyDescriptor(v, k)?.get)) return ODD
		simple.add(v)
	}
	const out = (list ? new Array(v.length) : {}) as Record<string, unknown>
	for (const k of keys) if ((out[k] = copyOf((v as Record<string, unknown>)[k])) === ODD) return ODD
	return out
}

/**
 * `read`, a $derived's value, for asks from outside an effect too. From the first one on, an effect
 * reads it, so a change marks it: with nothing listening, each ask checks every signal it was made
 * from, which is each setting of each option. The effect lasts as long as those signals, and keeps
 * what `read` holds on to: it may hold the properties, never a source or its rows.
 */
export function heard<T>(read: () => T): () => T {
	let listening = false
	return () => {
		if (!listening) {
			listening = true
			// In a turn of its own: an effect holds on to what it's made in, which here may be a view.
			queueMicrotask(() => {
				$effect.root(() => {
					$effect(() => void read())
				})
			})
		}
		return read()
	}
}

class Settings {
	constructor(private f: Field) {}
	/** Null for settings that can change with nothing told of it. */
	#copy = $derived.by(() => {
		const copy = copyOf(this.f)
		if (copy === ODD) return null
		texts.set(copy as Field, '')
		return copy as Field
	})
	#text = $derived.by(() => this.#copy && settingsText(this.#copy))
	copy = heard(() => this.#copy)
	text = heard(() => this.#text)
}

/** A list of properties, as a list of their copies: most steps change none of them. */
class Copies {
	constructor(private fields: readonly Field[]) {}
	#all = $derived.by(() => {
		const all = this.fields.map((f) => kept.get(f)?.copy())
		return all.every((c) => !!c) ? all : null
	})
	all = heard(() => this.#all)
}
const copies = new WeakMap<readonly Field[], Copies>()

/** Keeps the settings of properties that are Svelte state, so any change to one is told. */
export function keepSettings(fields: readonly Field[]): void {
	// In a root of its own: a $derived goes with what it's made in, and the property outlives the view that asks first.
	for (const f of fields) if (!kept.has(f)) $effect.root(() => void kept.set(f, new Settings(f)))
	if (!copies.has(fields)) $effect.root(() => void copies.set(fields, new Copies(fields)))
}

/** A list of properties by name and by id, and the ones stamped at an edit: asked for with every value. */
class Lookups {
	constructor(private fields: readonly Field[]) {}
	#byName = $derived.by(() => new Map(this.fields.map((f) => [f.name.toLowerCase(), f])))
	#byId = $derived.by(() => (keepSettings(this.fields), new Map(this.fields.map((f) => [f.id, f]))))
	#stamped = $derived.by(() => this.fields.filter((f) => f.auto === 'edited' || f.auto === 'edited-by'))
	byName = heard(() => this.#byName)
	byId = heard(() => this.#byId)
	stamped = heard(() => this.#stamped)
}
const lookups = new WeakMap<readonly Field[], Lookups>()
export function lookupsOf(fields: readonly Field[]): Lookups {
	let of = lookups.get(fields)
	if (!of) $effect.root(() => void lookups.set(fields, (of = new Lookups(fields))))
	return of!
}

/** `JSON.stringify(f)`. */
export function settingsText(f: Field): string {
	const text = kept.get(f)?.text() ?? texts.get(f)
	if (text) return text
	const made = JSON.stringify(f)
	if (text === '') texts.set(f, made)
	return made
}
/**
 * A property to read many times over (each option, for each group): its kept copy, which has no
 * signals to go through, else itself. One with a kind of its own is itself, for the app's functions.
 */
export function plainField(f: Field): Field {
	if (f.kind !== undefined || f.type === 'ref') return f
	return kept.get(f)?.copy() ?? f
}
/** `$state.snapshot(f)`, the same copy while nothing in the property changes: not to be changed. */
const settingsCopy = (f: Field): Field => kept.get(f)?.copy() ?? ($state.snapshot(f) as Field)
/** Every property's copy, the same list while none of them changes: not to be changed. */
export const settingsCopies = (fields: readonly Field[]): Field[] => copies.get(fields)?.all() ?? fields.map(settingsCopy)
