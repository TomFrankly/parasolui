// SettingRow: disabled with a reason, dependent sub-rows, badges.
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import Fixture from './SettingRowFixture.test.svelte'

afterEach(() => cleanup())

const rowOf = (name: string) => screen.getByRole('group', { name })

describe('SettingRow', () => {
	it('a badge sits after the name', () => {
		render(Fixture)
		expect(rowOf('Sync').querySelector('.parasol-setting-badge')).toHaveTextContent('New')
	})

	it('a sub-row is indented and works while its parent is on', () => {
		render(Fixture)
		const row = rowOf('Sync over cellular')
		expect(row).toHaveAttribute('data-sub')
		expect(row).not.toHaveAttribute('data-disabled')
		expect(row).toHaveAccessibleDescription('Uses your data plan.')
	})

	it('grays out with its reason, read with the row, while its parent is off', () => {
		const props = $state({ sync: false, cellular: false })
		render(Fixture, props)
		const row = rowOf('Sync over cellular')
		expect(row).toHaveAttribute('aria-disabled', 'true')
		expect(row).toHaveAccessibleDescription('Turn on Sync first')
		const inert = () => (row.querySelector('.parasol-setting-control') as HTMLElement & { inert?: boolean }).inert || row.querySelector('.parasol-setting-control')!.hasAttribute('inert')
		expect(inert()).toBe(true)
		// ↵ on the row doesn't work its control.
		row.focus()
		row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
		flushSync()
		expect(props.cellular).toBe(false)
		// Turning the parent on brings it back.
		props.sync = true
		flushSync()
		expect(row).not.toHaveAttribute('aria-disabled')
		expect(inert()).toBe(false)
	})
})

import rowSource from './SettingRow.svelte?raw'

describe('SettingRow buttons', () => {
	it('gives a button in the control slot a field\'s corners, not pill ends', () => {
		expect(rowSource).toMatch(/\.parasol-setting-control \{[^}]*--parasol-action-radius: var\(--radius-lg\);/)
	})
})
