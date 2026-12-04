import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const tokens = [
  '--bg-gradient', '--blob-1', '--blob-2', '--blob-3', '--art-blur-opacity',
  '--glass-bg', '--glass-bg-strong', '--glass-border', '--glass-highlight', '--glass-shadow',
  '--text-primary', '--text-secondary', '--text-muted', '--accent', '--accent-contrast',
  '--slider-track', '--slider-fill', '--overlay-dim', '--danger', '--success',
]

test('Liquid Glass defines every required token for both resolved modes', async () => {
  const css = await readFile(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
  for (const mode of ['light', 'dark']) {
    const block = css.match(new RegExp(`:root\\[data-skin="liquid-glass"\\]\\[data-theme="${mode}"\\]\\s*\\{([^}]+)\\}`))?.[1]
    assert.ok(block, `missing Liquid Glass ${mode} token block`)
    for (const token of tokens) assert.match(block, new RegExp(`${token}\\s*:`), `${token} missing in ${mode}`)
  }
})
