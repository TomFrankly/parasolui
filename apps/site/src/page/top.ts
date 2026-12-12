/**
 * Hydrates the header the build drew into index.html (SiteTop.svelte, with the props beside it), so
 * its Menu opens and its tooltips work. First of main.ts's imports: audience.ts then finds the
 * switch's buttons where they'll stay.
 */
import { hydrate } from 'svelte'
import SiteTop from './SiteTop.svelte'

const target = document.getElementById('site-top')
if (target?.dataset.props) hydrate(SiteTop, { target, props: JSON.parse(target.dataset.props) })
