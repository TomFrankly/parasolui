// Sample numbers for the @parasolui/ui/chart examples: a small web analytics site over November.
// Made up but shaped like real traffic (weekday peaks, a dip at the weekend, a rising trend).

const wave = (n: number, base: number, lift: number, seed: number) =>
	Array.from({ length: n }, (_, i) => {
		const day = (i + seed) % 7
		const weekend = day === 5 || day === 6 ? 0.72 : 1
		const noise = 0.9 + ((Math.sin((i + 1) * 12.9898 * (seed + 1)) * 43758.5453) % 1 + 1) % 1 * 0.2
		return Math.round((base + lift * (i / n)) * weekend * noise)
	})

export const days = Array.from({ length: 30 }, (_, i) => `Nov ${i + 1}`)
export const visitors = wave(30, 980, 420, 2)
export const previous = wave(30, 900, 120, 5)
export const sum = (a: number[]) => a.reduce((t, v) => t + v, 0)

export const months = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']
export const channels = [
	{ name: 'Organic', values: [8200, 8900, 9400, 10100, 11300, 12400] },
	{ name: 'Direct', values: [4100, 4300, 4200, 4800, 5100, 5600] },
	{ name: 'Referral', values: [2100, 2600, 2400, 2900, 3300, 3100] },
	{ name: 'Social', values: [900, 1400, 1800, 1600, 2200, 2700] },
]

export const weeks = ['Oct 6', 'Oct 13', 'Oct 20', 'Oct 27', 'Nov 3', 'Nov 10', 'Nov 17', 'Nov 24']
export const signups = [
	{ name: 'Free', values: [120, 138, 131, 156, 170, 162, 188, 201] },
	{ name: 'Pro', values: [34, 41, 38, 45, 52, 49, 61, 66] },
	{ name: 'Team', values: [8, 11, 9, 14, 12, 17, 19, 22] },
]

export const pages = [
	{ name: '/', value: 12840 },
	{ name: '/pricing', value: 6210 },
	{ name: '/docs/getting-started', value: 4980 },
	{ name: '/blog/notion-databases-for-students', value: 3720 },
	{ name: '/changelog', value: 1940 },
	{ name: '/about', value: 860 },
]

export const devices = [
	{ name: 'Desktop', value: 18240 },
	{ name: 'Mobile', value: 11320 },
	{ name: 'Tablet', value: 2396 },
]

export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'))
export const activity = weekdays.map((_, d) =>
	hours.map((_, h) => {
		const work = h >= 8 && h <= 18 ? 1 : h >= 19 && h <= 22 ? 0.55 : 0.12
		const weekend = d >= 5 ? 0.45 : 1
		return Math.round(80 * work * weekend * (0.75 + (((d * 7 + h * 13) % 10) / 20)))
	}),
)
