// The small app data-loss.spec.ts builds: the kit's parts that hold typing, each on a screen of its own (`?at=`).
import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'

mount(App, { target: document.getElementById('app')! })
