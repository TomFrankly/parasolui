import type { CellData, Value } from '../core/model'

const plain = (v: Value | undefined) => v === null || typeof v !== 'object'

/**
 * Whether a value reads as it did, so what's drawn for it stands: a source makes a new CellData on
 * every read. A list or rich text never does: its source may have changed it in place.
 */
export const sameCell = (was: CellData, d: CellData): boolean =>
	plain(d.value) && plain(d.formula) && Object.is(was.value, d.value) && was.origin === d.origin && Object.is(was.formula, d.formula) && was.error === d.error
