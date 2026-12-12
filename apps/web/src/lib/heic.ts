/**
 * HEIC/HEIF: what iPhones save photos as. Safari can open them itself; Chrome, Edge and
 * Firefox can't, so there we decode them with libheif (WebAssembly), loaded only when a
 * HEIC photo actually turns up (ARCHITECTURE.md → Photo upload).
 */

/** ISO-BMFF major/compatible brands that mean an HEIF still image (HEVC or otherwise). */
const HEIF_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'])

/**
 * True if `bytes` (the start of a file) is an HEIF image: an `ftyp` box whose major or
 * compatible brands include an HEIF brand. Doesn't trust the file name or MIME type,
 * which browsers often leave blank for `.heic` files.
 */
export function isHeifHeader(bytes: Uint8Array): boolean {
  const text = (start: number) => String.fromCharCode(...bytes.subarray(start, start + 4))
  if (bytes.length < 12 || text(4) !== 'ftyp') return false
  const boxSize = ((bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!) >>> 0
  const end = Math.min(bytes.length, boxSize || bytes.length)
  // Major brand at 8, minor version at 12, then compatible brands from 16.
  if (HEIF_BRANDS.has(text(8))) return true
  for (let at = 16; at + 4 <= end; at += 4) if (HEIF_BRANDS.has(text(at))) return true
  return false
}

/** Reads the start of `file` and says whether it's an HEIF image. */
export async function isHeif(file: Blob): Promise<boolean> {
  return isHeifHeader(new Uint8Array(await file.slice(0, 64).arrayBuffer()))
}

/** Decodes an HEIC photo with libheif, applying its rotation, for browsers that can't. */
export async function decodeHeif(file: Blob): Promise<ImageBitmap> {
  const { heicTo } = await import('heic-to/csp')
  return heicTo({ blob: file, type: 'bitmap', options: { imageOrientation: 'from-image' } })
}
