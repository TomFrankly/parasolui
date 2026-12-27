import type { DataSource } from './model'

/** Adds `count` empty rows from `at` (else last), in one call where the source has `addRows`; their ids, in order. */
export const addRowsTo = (s: DataSource, count: number, at?: number): string[] =>
	s.addRows ? s.addRows(count, at) : Array.from({ length: count }, (_, k) => s.addRow!(at === undefined ? undefined : at + k))
