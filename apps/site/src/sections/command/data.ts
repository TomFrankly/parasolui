/**
 * The Command bar section's sample notes and folders: enough to filter, open, move and search.
 * Nothing is saved and nothing changes; the palette only says what it would have done.
 */
export type SampleFolder = { id: string; name: string; icon: string }
export type SampleNote = { id: string; title: string; folder: string; text: string }

export const FOLDERS: SampleFolder[] = [
	{ id: 'inbox', name: 'Inbox', icon: 'lucide:inbox' },
	{ id: 'ideas', name: 'Ideas', icon: 'lucide:lightbulb' },
	{ id: 'journal', name: 'Journal', icon: 'lucide:book-open' },
	{ id: 'recipes', name: 'Recipes', icon: 'lucide:cooking-pot' },
	{ id: 'travel', name: 'Travel', icon: 'lucide:plane' },
	{ id: 'work', name: 'Work', icon: 'lucide:briefcase' },
]

export const NOTES: SampleNote[] = [
	{ id: 'n1', title: 'Weekend in Lisbon', folder: 'travel', text: 'Tram 28 early, before the crowds. Pastel de nata in Belém, then the river walk to the bookshop.' },
	{ id: 'n2', title: 'Sourdough starter', folder: 'recipes', text: 'Feed twice a day at room temperature. Equal weights of flour and water; it is ready when it doubles.' },
	{ id: 'n3', title: 'Q3 planning', folder: 'work', text: 'Three goals: ship the new editor, halve the bug queue, and write the docs we keep promising.' },
	{ id: 'n4', title: 'Reading list', folder: 'ideas', text: 'Short novels for the train. Something about bridges. The book on habits that everyone quotes.' },
	{ id: 'n5', title: 'Morning pages', folder: 'journal', text: 'Woke before the alarm. Coffee on the balcony while the street was still quiet.' },
	{ id: 'n6', title: 'Garden plan', folder: 'ideas', text: 'Tomatoes along the south fence, herbs by the door, and a bench where the light lands in the evening.' },
	{ id: 'n7', title: 'Team offsite', folder: 'work', text: 'Book the room by Friday. One day of planning, one day of walking and good food.' },
	{ id: 'n8', title: 'Lemon pasta', folder: 'recipes', text: 'Zest two lemons into butter, add pasta water and parmesan, finish with black pepper.' },
	{ id: 'n9', title: 'Packing list', folder: 'travel', text: 'Charger, adapter, rain jacket, the good walking shoes and one book too many.' },
	{ id: 'n10', title: 'Call notes', folder: 'inbox', text: 'Follow up on the quote, send the slides, and ask about the March dates.' },
]

export const folderName = (id: string) => FOLDERS.find((f) => f.id === id)?.name ?? ''

/** Notes whose title or text has every word typed. */
export function searchNotes(query: string): SampleNote[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean)
	return NOTES.filter((n) => {
		const hay = `${n.title} ${n.text}`.toLowerCase()
		return words.every((w) => hay.includes(w))
	})
}
