/**
 * Checks an uploaded photo by its bytes, not its name or the header it came with, and removes the
 * metadata (EXIF with GPS location, XMP, IPTC, text chunks) before it is stored. Only JPEG, PNG and
 * WebP pass; anything else, SVG and HTML included, is refused. The browser resizes and re-encodes
 * first, which already drops the metadata; this is for whatever reaches the API another way.
 */

export type PhotoType = "image/jpeg" | "image/png" | "image/webp";
export const PHOTO_TYPES: PhotoType[] = ["image/jpeg", "image/png", "image/webp"];

export type CleanPhoto = { type: PhotoType; bytes: Uint8Array; width: number; height: number };

/** Big enough for any phone photo, so a bigger one is not a photo. */
const MAX_SIDE = 12_000;

const ascii = (b: Uint8Array, at: number, text: string) => [...text].every((c, i) => b[at + i] === c.charCodeAt(0));

export function sniff(b: Uint8Array): PhotoType | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "image/png";
  if (b.length > 12 && ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP")) return "image/webp";
  return null;
}

/** The photo without its metadata, or null when it is not a readable JPEG, PNG or WebP. */
export function cleanPhoto(b: Uint8Array): CleanPhoto | null {
  const type = sniff(b);
  const out = type === "image/jpeg" ? jpeg(b) : type === "image/png" ? png(b) : type === "image/webp" ? webp(b) : null;
  if (!type || !out) return null;
  const { width, height } = out;
  if (!(width > 0 && height > 0 && width <= MAX_SIDE && height <= MAX_SIDE)) return null;
  return { type, ...out };
}

const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/**
 * JPEG: drops APP1 (EXIF, XMP), APP3–APP13 and APP15 (IPTC and others), comments, and APP2 unless it is
 * the ICC colour profile. Keeps JFIF and Adobe. Reads to the end-of-image marker and drops what follows:
 * phones append more pictures there (MPF previews, gain maps), each with its own EXIF and GPS.
 */
function jpeg(b: Uint8Array) {
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let width = 0;
  let height = 0;
  let scanned = false;
  let i = 2;
  const done = () => (scanned ? { bytes: concat(keep), width, height } : null);
  while (i + 2 <= b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i++; // fill byte
      continue;
    }
    if (marker === 0xd9) {
      keep.push(b.subarray(i, i + 2));
      return done();
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      keep.push(b.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > b.length) return null;
    const length = (b[i + 2] << 8) | b[i + 3];
    if (length < 2 || i + 2 + length > b.length) return null;
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof && length >= 7) {
      height = (b[i + 5] << 8) | b[i + 6];
      width = (b[i + 7] << 8) | b[i + 8];
    }
    const app = marker >= 0xe0 && marker <= 0xef;
    const icc = marker === 0xe2 && ascii(b, i + 4, "ICC_PROFILE");
    const kept = !(app && marker !== 0xe0 && marker !== 0xee && !icc) && marker !== 0xfe;
    if (kept) keep.push(b.subarray(i, i + 2 + length));
    i += 2 + length;
    if (marker === 0xda) {
      // Start of scan: image data up to the next marker. 0xFF is followed there by 0x00 (a stuffed byte) or a restart marker.
      if (!width) return null;
      scanned = true;
      const start = i;
      while (i + 1 < b.length && !(b[i] === 0xff && b[i + 1] !== 0x00 && b[i + 1] !== 0xff && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7))) i++;
      if (i + 1 >= b.length) {
        // No end-of-image marker: the data runs to the end of the file, so nothing follows it.
        keep.push(b.subarray(start));
        return done();
      }
      keep.push(b.subarray(start, i));
    }
  }
  return done();
}

/** PNG chunks that draw the picture. Text, time and EXIF chunks, and anything unknown, go. */
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "pHYs", "bKGD", "acTL", "fcTL", "fdAT"]);

function png(b: Uint8Array) {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const keep: Uint8Array[] = [b.subarray(0, 8)];
  let width = 0;
  let height = 0;
  let i = 8;
  while (i + 12 <= b.length) {
    const length = view.getUint32(i);
    const end = i + 12 + length;
    if (end > b.length) return null;
    const name = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    if (i === 8) {
      if (name !== "IHDR" || length < 8) return null;
      width = view.getUint32(i + 8);
      height = view.getUint32(i + 12);
    }
    if (PNG_KEEP.has(name)) keep.push(b.subarray(i, end));
    i = end;
    if (name === "IEND") return { bytes: concat(keep), width, height };
  }
  return null;
}

/** WebP: drops the EXIF and XMP chunks and their flags, and fixes the RIFF size. */
function webp(b: Uint8Array) {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const end = Math.min(b.length, 8 + view.getUint32(4, true));
  const keep: Uint8Array[] = [];
  let width = 0;
  let height = 0;
  let i = 12;
  while (i + 8 <= end) {
    const name = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
    const size = view.getUint32(i + 4, true);
    const next = i + 8 + size + (size & 1);
    if (i + 8 + size > end) return null;
    const data = i + 8;
    if (name === "VP8X" && size >= 10) {
      const chunk = b.slice(i, i + 8 + size + (size & 1));
      chunk[8] &= ~(0x08 | 0x04); // EXIF and XMP flags
      width = 1 + (b[data + 4] | (b[data + 5] << 8) | (b[data + 6] << 16));
      height = 1 + (b[data + 7] | (b[data + 8] << 8) | (b[data + 9] << 16));
      keep.push(chunk);
    } else if (name === "EXIF" || name === "XMP ") {
      // dropped
    } else {
      if (!width && name === "VP8 " && size >= 10 && b[data + 3] === 0x9d && b[data + 4] === 0x01 && b[data + 5] === 0x2a) {
        width = view.getUint16(data + 6, true) & 0x3fff;
        height = view.getUint16(data + 8, true) & 0x3fff;
      } else if (!width && name === "VP8L" && size >= 5 && b[data] === 0x2f) {
        const bits = view.getUint32(data + 1, true);
        width = (bits & 0x3fff) + 1;
        height = ((bits >> 14) & 0x3fff) + 1;
      }
      keep.push(b.subarray(i, Math.min(next, end)));
    }
    i = next;
  }
  if (!keep.length) return null;
  const body = concat(keep);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  new DataView(head.buffer).setUint32(4, 4 + body.length, true);
  return { bytes: concat([head, body]), width, height };
}
