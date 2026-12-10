// The root pages follow the system's light or dark setting, with the kit's Light and Dark themes.
const light = matchMedia('(prefers-color-scheme: light)')
const apply = () => {
	const html = document.documentElement.classList
	html.toggle('light-mode', light.matches)
	for (const dark of ['ui-lab-dark', 'dark-mode']) html.toggle(dark, !light.matches)
}
apply()
light.addEventListener('change', apply)
