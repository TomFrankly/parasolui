// The demos on a page of their own, for working on them: `demos.html?demo=notes`.
import { mount } from 'svelte'
import './kit.css'
import DemoStage from './DemoStage.svelte'

const start = new URLSearchParams(location.search).get('demo') ?? undefined
mount(DemoStage, { target: document.getElementById('app')!, props: { fill: true, start } })
