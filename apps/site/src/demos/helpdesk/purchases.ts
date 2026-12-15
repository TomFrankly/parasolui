/**
 * The Help desk demo's made-up purchase history: what each customer of the fictional planner has
 * paid for, newest first, for the Customer tab and the assistant. Made from the customer's plan and
 * a hash of their email, so it's the same on every visit; dates count back from today.
 */
import type { StatusTone } from '@parasolui/ui/desktop'

export type PurchaseStatus = 'paid' | 'refunded' | 'pending' | 'failed'
export type Purchase = { id: string; date: Date; item: string; amount: number; status: PurchaseStatus }

export const PURCHASE_STATUS: Record<PurchaseStatus, { label: string; tone: StatusTone }> = {
	paid: { label: 'Paid', tone: 'ok' },
	refunded: { label: 'Refunded', tone: 'neutral' },
	pending: { label: 'Pending', tone: 'info' },
	failed: { label: 'Failed', tone: 'error' },
}

/** Each plan's charge and its line on an invoice. */
const PLANS: Record<string, { item: string; amount: number; every: 'month' | 'year' }> = {
	Pro: { item: 'Pro plan, monthly', amount: 12, every: 'month' },
	Team: { item: 'Team plan, monthly (5 seats)', amount: 48, every: 'month' },
	Business: { item: 'Business plan, yearly (20 seats)', amount: 1_920, every: 'year' },
}
const EXTRAS = [
	{ item: 'Template pack: Agency', amount: 19 },
	{ item: 'Template pack: Product launch', amount: 19 },
	{ item: 'Extra storage (100 GB)', amount: 24 },
	{ item: 'Onboarding session', amount: 149 },
]

function hash(text: string) {
	let h = 2166136261
	for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
	return h >>> 0
}

/** A day `n` months and `days` days before today. */
const monthsAgo = (n: number, days: number) => {
	const d = new Date()
	d.setMonth(d.getMonth() - n)
	d.setDate(d.getDate() - days)
	return d
}

const cache = new Map<string, Purchase[]>()

/** A customer's purchases, newest first. A Free customer may have bought only extras, or nothing. */
export function purchasesOf(email: string, plan: string): Purchase[] {
	const key = `${email}|${plan}`
	const kept = cache.get(key)
	if (kept) return kept
	const h = hash(email)
	const day = 1 + (h % 26)
	const out: Purchase[] = []
	const p = PLANS[plan]
	if (p) {
		const n = p.every === 'year' ? 2 : 3 + (h % 3)
		for (let i = 0; i < n; i++) {
			const date = p.every === 'year' ? monthsAgo(i * 12 + 1, day) : monthsAgo(i, day)
			// The newest charge of some customers is still going through, or was declined.
			const status: PurchaseStatus = i === 0 && h % 7 === 0 ? 'failed' : i === 0 && h % 5 === 0 ? 'pending' : 'paid'
			out.push({ id: `${key}-${i}`, date, item: p.item, amount: p.amount, status })
		}
	}
	const extra = EXTRAS[h % EXTRAS.length]
	if (h % 3 !== 0) out.push({ id: `${key}-x`, date: monthsAgo(2 + (h % 4), (day + 9) % 28), item: extra.item, amount: extra.amount, status: h % 4 === 0 ? 'refunded' : 'paid' })
	out.sort((a, b) => b.date.getTime() - a.date.getTime())
	cache.set(key, out)
	return out
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
export const formatMoney = (n: number) => money.format(n)
/** "Nov 3, 2026". */
export const formatDay = (d: Date) => dayFormat.format(d)
