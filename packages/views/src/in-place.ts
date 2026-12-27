/**
 * For what an app's own source hands out (./tracked): an object it has changed inside since is handed
 * out as a new one, as what's drawn from the old one would take the same object for no change. Until
 * then everything is the source's own.
 *
 * Only lists and plain objects are looked into, and only they are copied, those on the way to a
 * change. Anything else (a function, a component, a File, a class's instance) is itself, told apart
 * by which one it is; a Date by its time.
 */
type Held = { keys: string[] | null; values: unknown[]; now: object }

/** How far in it looks: past any value or page an app has, and short of running out of stack. Deeper is told apart by which object it is. */
const DEEP = 200

const kindOf = (v: object): 'list' | 'plain' | 'date' | null => {
	if (Array.isArray(v)) return 'list'
	const of = Object.getPrototypeOf(v)
	return of === Object.prototype || of === null ? 'plain' : v instanceof Date ? 'date' : null
}

/** A look at one source's objects, which remembers what each held when it was last handed out. */
export function inPlace(): <T>(v: T) => T {
	const held = new WeakMap<object, Held>()
	/** The objects it's inside of: one that holds itself is looked at once, and its copy still holds the first. */
	const within: object[] = []
	const look = (v: unknown): unknown => {
		if (typeof v !== 'object' || v === null) return v
		const kind = kindOf(v)
		if (!kind || within.length >= DEEP || within.includes(v)) return v
		const was = held.get(v)
		if (kind === 'date') {
			const time = (v as Date).getTime()
			if (was && Object.is(was.values[0], time)) return was.now
			const now = was ? new Date(time) : v
			held.set(v, { keys: null, values: [time], now })
			return now
		}
		within.push(v)
		try {
			const keys = kind === 'list' ? null : Object.keys(v)
			const n = keys ? keys.length : (v as unknown[]).length
			let same = !!was && was.values.length === n
			// What it holds now, made only once something differs from what it held.
			let values: unknown[] | null = same ? null : new Array(n)
			// New here, but around an object that has changed since it was handed out.
			let around = false
			for (let i = 0; i < n; i++) {
				const own = keys ? (v as Record<string, unknown>)[keys[i]] : (v as unknown[])[i]
				const x = look(own)
				if (x !== own && own === own) around = true
				if (same && !(Object.is(x, was!.values[i]) && (!keys || keys[i] === was!.keys![i]))) {
					same = false
					values = was!.values.slice(0, i)
				}
				if (values) values[i] = x
			}
			if (same) return was!.now
			const now = !was && !around ? v : keys ? copyOf(v, keys, values!) : values!.slice()
			held.set(v, { keys, values: values!, now })
			return now
		} finally {
			within.pop()
		}
	}
	return look as <T>(v: T) => T
}

/** A plain object like `v` with these values: its symbols come too, and its having no prototype. */
function copyOf(v: object, keys: string[], values: unknown[]): object {
	const out: object = Object.assign(Object.create(Object.getPrototypeOf(v)), v)
	keys.forEach((key, i) => Object.defineProperty(out, key, { value: values[i], writable: true, enumerable: true, configurable: true }))
	return out
}

const seenIn = new WeakMap<object, boolean>()
/** Whether a value holds something `inPlace` can't look into (a class's instance, a Map), which may change with nothing to show for it. `v`: as `inPlace` handed it out, so the same object holds the same. */
export function opaque(v: unknown, within: object[] = []): boolean {
	if (typeof v !== 'object' || v === null || within.includes(v)) return false
	const known = within.length ? undefined : seenIn.get(v)
	if (known !== undefined) return known
	const kind = kindOf(v)
	const told = !kind || (kind !== 'date' && (within.length >= DEEP || Object.values(v).some((x) => opaque(x, [...within, v]))))
	if (!within.length) seenIn.set(v, told)
	return told
}
