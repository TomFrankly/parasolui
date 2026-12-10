// The demos on a page of their own, for working on them: `demos.html?demo=notes`.
import { mount } from 'svelte'
import './kit.css'
import DemoStage from './DemoStage.svelte'
import { DEMOS } from './demos/registry'
import { stage } from './stage.svelte'

void stage.show(new URLSearchParams(location.search).get('demo') ?? DEMOS[0]?.id ?? '')
mount(DemoStage, { target: document.getElementById('app')! })
