import { describe, expect, it } from 'vitest'
import { mod, parseEntries, parseImport, sampleEntries, secureRandomInt, shuffle } from './lib.js'

describe('lib', () => {
  it('mod wraps negatives', () => {
    expect(mod(-1, 5)).toBe(4)
    expect(mod(7, 5)).toBe(2)
  })

  it('secureRandomInt stays in range', () => {
    for (let i = 0; i < 1000; i++) {
      const v = secureRandomInt(7)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(7)
    }
  })

  it('shuffle keeps the same items without mutating', () => {
    const src = [1, 2, 3, 4, 5, 6]
    const out = shuffle(src)
    expect(src).toEqual([1, 2, 3, 4, 5, 6])
    expect([...out].sort()).toEqual(src)
  })

  it('parseEntries trims and drops blank lines', () => {
    expect(parseEntries(' a \r\n\n b\n')).toEqual(['a', 'b'])
  })

  it('parseImport takes the first CSV column', () => {
    expect(parseImport('"Ann",1\nBob;2', 'x.csv')).toEqual(['Ann', 'Bob'])
    expect(parseImport('a,b', 'x.txt')).toEqual(['a,b'])
  })

  it('sampleEntries returns the requested count', () => {
    expect(sampleEntries(50)).toHaveLength(50)
  })
})
