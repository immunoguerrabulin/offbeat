import { describe, expect, it } from 'vitest'
import { normalizeAnswer } from '../../src/engine/normalize'

describe('normalizeAnswer', () => {
  it('lower-cases and collapses whitespace', () => {
    expect(normalizeAnswer('  New   YORK ')).toBe('new york')
  })
  it('strips diacritics', () => {
    expect(normalizeAnswer("Côte d'Ivoire")).toBe('cote divoire')
    expect(normalizeAnswer('São Tomé and Príncipe')).toBe('sao tome and principe')
  })
  it('removes apostrophes but turns other punctuation into spaces', () => {
    expect(normalizeAnswer("All the King's Men")).toBe('all the kings men')
    expect(normalizeAnswer('Kramer vs. Kramer')).toBe('kramer vs kramer')
    expect(normalizeAnswer('Ben-Hur')).toBe('ben hur')
    expect(normalizeAnswer('Oliver!')).toBe('oliver')
  })
  it('handles curly apostrophes and backticks', () => {
    expect(normalizeAnswer('Love’s Labour’s Lost')).toBe('loves labours lost')
    expect(normalizeAnswer('Hawai`i')).toBe('hawaii')
  })
  it('treats & as "and"', () => {
    expect(normalizeAnswer('Antony & Cleopatra')).toBe('antony and cleopatra')
  })
  it('strips a leading article only when asked, and never the whole input', () => {
    expect(normalizeAnswer('The Tempest')).toBe('the tempest')
    expect(normalizeAnswer('The Tempest', { stripLeadingArticles: true })).toBe('tempest')
    expect(normalizeAnswer('A Man for All Seasons', { stripLeadingArticles: true })).toBe('man for all seasons')
    expect(normalizeAnswer('An American in Paris', { stripLeadingArticles: true })).toBe('american in paris')
    expect(normalizeAnswer('The', { stripLeadingArticles: true })).toBe('the')
    expect(normalizeAnswer('Theodore', { stripLeadingArticles: true })).toBe('theodore')
  })
  it('returns an empty string for punctuation-only input', () => {
    expect(normalizeAnswer(' ... ')).toBe('')
    expect(normalizeAnswer('')).toBe('')
  })
  it('maps Latin letters that have no Unicode decomposition', () => {
    expect(normalizeAnswer('Straße')).toBe('strasse')
    expect(normalizeAnswer('Ørsted')).toBe('orsted')
  })
  it('keeps digits', () => {
    expect(normalizeAnswer('12 Years a Slave')).toBe('12 years a slave')
  })
})
