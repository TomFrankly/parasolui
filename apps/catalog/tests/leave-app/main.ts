// The small app views-data-loss.spec.ts opens from the dev server: one view, on a page the app can leave.
import { mount } from 'svelte'
import '../../src/app.css'
import App from './App.svelte'

mount(App, { target: document.getElementById('app')! })
