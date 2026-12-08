/**
 * Which entry the entry pane shows when a section opens. One rule for every section, the
 * lists and the Foundations pages alike: the open entry stays if it belongs to the section, else
 * the section's first entry is picked (rule 48: a detail beside a full list is never empty). On a
 * phone, where picking an entry opens it over the list, nothing is picked.
 */
export function entryForSection(ids: readonly string[], selected: string | null, { pickFirst }: { pickFirst: boolean }): string | null {
	if (selected !== null && ids.includes(selected)) return selected
	return pickFirst ? (ids[0] ?? null) : null
}
