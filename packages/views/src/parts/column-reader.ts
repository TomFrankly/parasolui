import { positionsOf } from '../core/columns'
import type { DataSource, Value } from '../core/model'

/**
 * Reads a field's values for rows: from the source's column (DataSource.column) by each row's place
 * in its rows, else a cell at a time. Cells wherever the column could answer otherwise than `cell`:
 * rows kept as deep state (`raw: false`), which change in place without renewing a column, and rows
 * that repeat an id (the column holds each, `cell` answers for one).
 */
export function columnReader(source: DataSource): (row: string, field: string) => Value {
	const cells = (row: string, field: string) => source.cell(row, field).value
	if (!source.column || (source as { raw?: boolean }).raw === false) return cells
	const at = positionsOf(source.rows)
	if (at.size !== source.rows.length) return cells
	const cols = new Map<string, readonly Value[]>()
	return (row, field) => {
		const i = at.get(row)
		if (i === undefined) return source.cell(row, field).value
		let col = cols.get(field)
		if (!col) cols.set(field, (col = source.column!(field)))
		return col[i]
	}
}
