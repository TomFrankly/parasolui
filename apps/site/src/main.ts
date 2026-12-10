// Placeholder until the landing page is built: the hero's demos load after first paint.
import { mount } from 'svelte'
requestAnimationFrame(() =>
	setTimeout(async () => {
		await import('./kit.css')
		const { default: DemoStage } = await import('./DemoStage.svelte')
		mount(DemoStage, { target: document.getElementById('hero')! })
	}, 0),
)
