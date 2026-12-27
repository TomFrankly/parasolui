// The small app offline.spec.ts builds: one draft kept in the browser, and a screen that loads later.
import { mount } from 'svelte'
import App from './App.svelte'

mount(App, { target: document.getElementById('app')! })
