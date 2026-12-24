/** How a value reads as text, and how text sorts: what the types go by, and the first sort of many texts. */
import { iconCellText, isIconCell, type Field, type Value } from './model'
import { isPicture } from './picture'
import { isRich, plainText } from './rich'

// Rich text reads as its plain text (./rich), for format, copy, sort, filters and groups.
// A framed picture reads as its address.
export const text = (v: Value) => (v === null ? '' : Array.isArray(v) ? v.join(', ') : isRich(v) ? plainText(v) : isIconCell(v) ? iconCellText(v) : isPicture(v) ? v.src : String(v))
export const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

const AS_TEXT = new Set<string>(['text', 'url', 'email', 'phone'])
/** The text a property is sorted by, and how two compare, where text is all it's sorted by; null for any other. */
export const sortsAsText = (f: Field) => (f.kind === undefined && AS_TEXT.has(f.type) ? { text, compare: collator.compare } : null)
