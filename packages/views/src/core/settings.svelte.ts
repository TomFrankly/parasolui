/**
 * A property's settings as text (./columns settingsKey), for one that is Svelte state: written out
 * once, and again only when one of its settings changes. A choice with a few hundred options is a
 * long text, and a view asks for it on every query.
 */
import type { Field } from './model'

const kept = new WeakMap<Field, Settings>()

/** Whether every part of a value is plain: what else there may be (a class's instance, a getter) can change with no signal. */
function told(v: unknown): boolean {
	if (typeof v !== 'object' || v === null) return true
	const of = Object.getPrototypeOf(v)
	if (!Array.isArray(v) && of !== Object.prototype && of !== null) return false
	return Object.keys(v).every((k) => !Object.getOwnPropertyDescriptor(v, k)?.get && told((v as Record<string, unknown>)[k]))
}

class Settings {
	constructor(private f: Field) {}
	#told = $derived.by(() => told(this.f))
	/** Null for settings that can change with nothing told of it. */
	text = $derived.by(() => (this.#told ? JSON.stringify(this.f) : null))
	copy = $derived.by(() => (this.#told ? ($state.snapshot(this.f) as Field) : null))
}

/** Keeps the settings of properties that are Svelte state, so any change to one is told. */
export function keepSettings(fields: readonly Field[]): void {
	for (const f of fields) {
		if (kept.has(f)) continue
		// In a root of its own: a $derived goes with what it's made in, and the property outlives the view that asks first.
		$effect.root(() => void kept.set(f, new Settings(f)))
	}
}

/** `JSON.stringify(f)`. */
export const settingsText = (f: Field): string => kept.get(f)?.text ?? JSON.stringify(f)
/** `$state.snapshot(f)`, the same copy while nothing in the property changes: not to be changed. */
export const settingsCopy = (f: Field): Field => kept.get(f)?.copy ?? ($state.snapshot(f) as Field)
