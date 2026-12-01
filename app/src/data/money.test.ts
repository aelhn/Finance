import { describe, expect, it } from 'vitest'
import { formatCents, parseAmount } from './money'

const NBSP = String.fromCharCode(0xa0), NNBSP = String.fromCharCode(0x202f) // espaces insécables (normale, fine)

describe('parseAmount', () => {
  it.each([
    ['12,5', 1250], ['12.50', 1250], ['12,50 €', 1250], ['12', 1200], [',5', 50],
    ['1 254,00', 125400], [`1${NBSP}254,00`, 125400], [`1${NNBSP}254,00`, 125400],
    ['-9,60', -960], ['+3', 300], ['0,07', 7],
  ])('%s → %i centimes', (text, cents) => expect(parseAmount(text)).toBe(cents))

  it.each(['', '€', 'abc', '12,345', '1.254,00', '12,,5', '-', '1e3'])('refuse « %s »', (text) =>
    expect(parseAmount(text)).toBeNull())
})

describe('formatCents', () => {
  it('affiche en euros avec espaces insécables (jamais coupé)', () => {
    expect(formatCents(125400)).toBe(`1${NNBSP}254,00${NBSP}€`)
    expect(formatCents(-960)).toBe(`-9,60${NBSP}€`)
  })
})
