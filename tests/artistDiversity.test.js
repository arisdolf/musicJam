import test from 'node:test'
import assert from 'node:assert/strict'
import { takeArtistSlot } from '../src/utils/artistDiversity.js'

test('caps tracks at two per artist across case and punctuation variants', () => {
  const counts = new Map()

  assert.equal(takeArtistSlot({ artist: 'Daft Punk' }, counts), true)
  assert.equal(takeArtistSlot({ artist: 'DAFT-PUNK' }, counts), true)
  assert.equal(takeArtistSlot({ artist: 'daft.punk' }, counts), false)
  assert.equal(counts.get('daftpunk'), 2)
})

test('normalizes Unicode compatibility forms and non-Latin names', () => {
  const latin = new Map()
  assert.equal(takeArtistSlot({ artist: 'ＡＢＢＡ' }, latin), true)
  assert.equal(takeArtistSlot({ artist: 'ABBA' }, latin), true)
  assert.equal(takeArtistSlot({ artist: 'abba' }, latin), false)

  const korean = new Map()
  assert.equal(takeArtistSlot({ artist: '방탄소년단' }, korean), true)
  assert.equal(takeArtistSlot({ artist: '방탄 소년단' }, korean), true)
  assert.equal(takeArtistSlot({ artist: '방탄소년단!' }, korean), false)
})

test('leaves missing artist names uncapped', () => {
  const counts = new Map()

  assert.equal(takeArtistSlot({ artist: '' }, counts), true)
  assert.equal(takeArtistSlot({ artist: '   ' }, counts), true)
  assert.equal(takeArtistSlot({}, counts), true)
  assert.equal(counts.size, 0)
})
