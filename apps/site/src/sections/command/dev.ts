// The Command bar section on its own, in a box of the landing page's size, for working on it.
import { mount } from 'svelte'
import '../../kit.css'
import Section from './Section.svelte'

mount(Section, { target: document.getElementById('box')! })
