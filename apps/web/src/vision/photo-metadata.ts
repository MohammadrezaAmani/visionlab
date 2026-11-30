export type PhotoMetadata = {
  capturedAt?: string;
  make?: string;
  camera?: string;
  orientation?: number;
};
/** JPEG APP1 Exif only; every offset is checked within the segment. No GPS or serial number extraction. */
export function readExifJPEG(bytes: Uint8Array): PhotoMetadata {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 4 || d.getUint16(0) !== 0xffd8) return {};
  let p = 2;
  while (p + 4 <= bytes.length) {
    if (bytes[p] !== 0xff) break;
    while (p < bytes.length && bytes[p] === 0xff) p++;
    const marker = bytes[p++]!;
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (p + 2 > bytes.length) break;
    const length = d.getUint16(p);
    if (length < 2 || p + length > bytes.length) break;
    const start = p + 2,
      end = p + length;
    p = end;
    if (
      marker !== 0xe1 ||
      end - start < 14 ||
      String.fromCharCode(...bytes.subarray(start, start + 6)) !== 'Exif\0\0'
    )
      continue;
    try {
      return parseTIFF(
        new DataView(
          bytes.buffer,
          bytes.byteOffset + start + 6,
          end - start - 6,
        ),
      );
    } catch {
      return {};
    }
  }
  return {};
}
function parseTIFF(d: DataView): PhotoMetadata {
  const order = d.getUint16(0),
    little = order === 0x4949;
  if ((!little && order !== 0x4d4d) || d.getUint16(2, little) !== 42) return {};
  const u16 = (i: number) => d.getUint16(i, little),
    u32 = (i: number) => d.getUint32(i, little);
  const out: PhotoMetadata = {};
  let original: string | undefined,
    exif = 0;
  function ifd(offset: number, secondary: boolean) {
    if (offset < 8 || offset + 2 > d.byteLength) return;
    const count = u16(offset);
    if (offset + 2 + count * 12 > d.byteLength) return;
    for (let i = 0; i < count; i++) {
      const at = offset + 2 + i * 12,
        tag = u16(at),
        type = u16(at + 2),
        length = u32(at + 4);
      if (!secondary && tag === 0x8769 && type === 4 && length === 1) {
        exif = u32(at + 8);
        continue;
      }
      if (!secondary && tag === 0x112 && type === 3 && length === 1) {
        const value = u16(at + 8);
        if (value >= 1 && value <= 8) out.orientation = value;
        continue;
      }
      if (
        type !== 2 ||
        length < 1 ||
        length > 4096 ||
        !(secondary ? tag === 0x9003 : [0x10f, 0x110].includes(tag))
      )
        continue;
      const pos = length <= 4 ? at + 8 : u32(at + 8);
      if (pos + length > d.byteLength) continue;
      const text = new TextDecoder()
        .decode(new Uint8Array(d.buffer, d.byteOffset + pos, length))
        .replace(/\0.*$/s, '')
        .trim();
      if (!text) continue;
      if (tag === 0x10f) out.make = text;
      else if (tag === 0x110) out.camera = text;
      else if (tag === 0x9003) original = text;
    }
  }
  ifd(u32(4), false);
  if (exif) ifd(exif, true);
  if (original) {
    const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(
      original,
    );
    if (m) {
      const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
      const dt = new Date(iso + 'Z');
      if (
        Number.isFinite(dt.getTime()) &&
        dt.toISOString().slice(0, 19) === iso
      )
        out.capturedAt = iso;
    }
  }
  return out;
}
/** Read only the JPEG header. The bound is a metadata scan budget, not a file-size limit. */
export async function photoMetadata(file: Blob) {
  return readExifJPEG(
    new Uint8Array(await file.slice(0, 1024 * 1024).arrayBuffer()),
  );
}
export function differenceHash(pixels: ArrayLike<number>) {
  if (pixels.length !== 9 * 8 * 4) throw Error('Expected 9 × 8 RGBA pixels');
  let bits = 0n;
  const gray = (i: number) =>
    0.299 * pixels[i]! + 0.587 * pixels[i + 1]! + 0.114 * pixels[i + 2]!;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const i = (y * 9 + x) * 4;
      bits = (bits << 1n) | (gray(i) > gray(i + 4) ? 1n : 0n);
    }
  return bits.toString(16).padStart(16, '0');
}
export function visualDistance(a: string, b: string) {
  if (!/^[a-f0-9]{16}$/i.test(a) || !/^[a-f0-9]{16}$/i.test(b)) return Infinity;
  let diff = BigInt('0x' + a) ^ BigInt('0x' + b),
    n = 0;
  while (diff) {
    diff &= diff - 1n;
    n++;
  }
  return n;
}
