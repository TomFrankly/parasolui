// The small app unsaved.spec.ts builds: one page of text, saved through a slow worker.
import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'

mount(App, { target: document.getElementById('app')! })
