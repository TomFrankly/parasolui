/**
 * Grouped rows (a QueryResult's `rows`) known to show each row once: grouped by a property whose
 * every value falls in one group at most (a choice, not a multi-choice). Then a view's rows and its
 * calculations take them as they are, where a row in two groups would otherwise need every row
 * looked through to count it once, on each part of rows coming in parts.
 */
export const onceRows = new WeakSet<readonly string[]>()

/** The rows, each once: as they are when known to be (`onceRows`), else with repeats left out. */
export const eachOnce = (rows: string[]): string[] => (onceRows.has(rows) ? rows : [...new Set(rows)])
