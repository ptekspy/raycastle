import { PngError } from '../core/errors';
import { crc32, crc32Update } from './crc32';

export const PNG_SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

export interface PngChunk {
  /** Four-letter chunk type such as `IHDR` or `IDAT`. */
  type: string;
  data: Uint8Array;
}

export function readU32(bytes: Uint8Array, offset: number): number {
  return (
    (((bytes[offset] as number) << 24) |
      ((bytes[offset + 1] as number) << 16) |
      ((bytes[offset + 2] as number) << 8) |
      (bytes[offset + 3] as number)) >>>
    0
  );
}

export function writeU32(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

function typeToString(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset] as number,
    bytes[offset + 1] as number,
    bytes[offset + 2] as number,
    bytes[offset + 3] as number,
  );
}

/**
 * Splits a PNG byte stream into chunks, verifying the signature and each
 * chunk's CRC. Stops after IEND; trailing bytes are ignored.
 */
export function readChunks(bytes: Uint8Array): PngChunk[] {
  if (bytes.length < PNG_SIGNATURE.length) throw new PngError('File is too short to be a PNG');
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) throw new PngError('Missing PNG signature; this is not a PNG file');
  }
  const chunks: PngChunk[] = [];
  let offset = PNG_SIGNATURE.length;
  for (;;) {
    if (offset + 12 > bytes.length) throw new PngError('Truncated PNG: ran out of data before the IEND chunk');
    const length = readU32(bytes, offset);
    const type = typeToString(bytes, offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.length) throw new PngError(`Truncated PNG: chunk ${type} claims ${length} bytes`);
    const expected = readU32(bytes, dataEnd);
    const actual = crc32(bytes, offset + 4, dataEnd);
    if (expected !== actual) {
      throw new PngError(
        `CRC mismatch in ${type} chunk (stored ${expected.toString(16)}, computed ${actual.toString(16)})`,
      );
    }
    chunks.push({ type, data: bytes.subarray(dataStart, dataEnd) });
    offset = dataEnd + 4;
    if (type === 'IEND') return chunks;
  }
}

/** Serialises chunks behind the PNG signature, computing lengths and CRCs. */
export function writeChunks(chunks: readonly PngChunk[]): Uint8Array {
  let size = PNG_SIGNATURE.length;
  for (const chunk of chunks) size += 12 + chunk.data.length;
  const out = new Uint8Array(size);
  out.set(PNG_SIGNATURE, 0);
  let offset = PNG_SIGNATURE.length;
  for (const chunk of chunks) {
    if (chunk.type.length !== 4) throw new PngError(`Chunk type must be four characters, got "${chunk.type}"`);
    writeU32(out, offset, chunk.data.length);
    for (let i = 0; i < 4; i++) out[offset + 4 + i] = chunk.type.charCodeAt(i);
    out.set(chunk.data, offset + 8);
    let crc = crc32Update(0xffffffff, out, offset + 4, offset + 8 + chunk.data.length);
    crc = (crc ^ 0xffffffff) >>> 0;
    writeU32(out, offset + 8 + chunk.data.length, crc);
    offset += 12 + chunk.data.length;
  }
  return out;
}
