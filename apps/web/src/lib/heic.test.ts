import { describe, expect, it } from 'vitest'
import { isHeifHeader } from './heic.ts'

/** An `ftyp` box with the given major and compatible brands. */
function ftyp(major: string, compatible: string[]): Uint8Array {
  const body = [major, '\0\0\0\0', ...compatible].join('')
  const size = 8 + body.length
  return new Uint8Array([0, 0, 0, size, ...[...`ftyp${body}`].map((c) => c.charCodeAt(0))])
}

describe('isHeifHeader', () => {
  it('spots an iPhone HEIC photo', () => {
    expect(isHeifHeader(ftyp('heic', ['mif1', 'heic']))).toBe(true)
  })

  it('spots HEIF by a compatible brand alone', () => {
    expect(isHeifHeader(ftyp('isom', ['mif1']))).toBe(true)
  })

  it('ignores other ISO media files, like MP4 video', () => {
    expect(isHeifHeader(ftyp('isom', ['isom', 'mp41']))).toBe(false)
  })

  it('ignores JPEG and short files', () => {
    expect(
      isHeifHeader(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1])),
    ).toBe(false)
    expect(isHeifHeader(new Uint8Array([0, 0, 0]))).toBe(false)
  })
})
