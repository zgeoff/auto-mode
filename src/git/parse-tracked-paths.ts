const MAX_VERSION = 4;
const HEADER_BYTES = 12;
const CHECKSUM_BYTES = 20;
const EXTENDED_FLAG = 0x40_00;

// The wanted paths that the index lists, as an index on disk lists them. It
// returns null for an index it cannot read in full: an unknown version, a split
// index, or bytes that end early.
export function parseTrackedPaths(
  index: Uint8Array,
  wanted: readonly string[],
): Set<string> | null {
  const bytes = Buffer.from(index.buffer, index.byteOffset, index.byteLength);

  if (bytes.length < HEADER_BYTES + CHECKSUM_BYTES || bytes.toString('latin1', 0, 4) !== 'DIRC') {
    return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const version = view.getUint32(4);
  const count = view.getUint32(8);

  if (version < 2 || version > MAX_VERSION) {
    return null;
  }

  try {
    const tracked = new Set<string>();

    let offset = HEADER_BYTES;
    let previous: Buffer<ArrayBufferLike> = Buffer.alloc(0);

    for (let entry = 0; entry < count; entry += 1) {
      const isExtended = version >= 3 && (view.getUint16(offset + 60) & EXTENDED_FLAG) !== 0;
      const start = offset + (isExtended ? 64 : 62);
      let path: Buffer<ArrayBufferLike>;

      if (version === MAX_VERSION) {
        const strip = parseOffsetVarint(view, start);
        const end = getEntryEnd(bytes, strip.next);

        path = Buffer.concat([
          previous.subarray(0, previous.length - strip.value),
          bytes.subarray(strip.next, end),
        ]);

        offset = end + 1;
        previous = path;
      } else {
        const end = getEntryEnd(bytes, start);

        path = bytes.subarray(start, end);
        offset += Math.ceil((end - offset + 1) / 8) * 8;
      }

      addIfWanted(tracked, path.toString('utf8'), wanted);
    }

    return isSplitIndex(view, bytes, offset) ? null : tracked;
  } catch {
    return null;
  }
}

function parseOffsetVarint(
  view: DataView,
  start: number,
): { readonly value: number; readonly next: number } {
  let position = start;
  let byte = view.getUint8(position);
  let value = byte & 0x7f;

  while ((byte & 0x80) !== 0) {
    position += 1;
    byte = view.getUint8(position);
    value = (value + 1) * 128 + (byte & 0x7f);
  }

  return { value, next: position + 1 };
}

function getEntryEnd(bytes: Buffer, start: number): number {
  const end = bytes.indexOf(0, start);

  if (end === -1) {
    throw new RangeError('The index entry has no end.');
  }

  return end;
}

function addIfWanted(tracked: Set<string>, path: string, wanted: readonly string[]): void {
  // A sparse index lists a whole directory as one entry that ends in a slash.
  for (const candidate of wanted) {
    if (candidate === path || (path.endsWith('/') && candidate.startsWith(path))) {
      tracked.add(candidate);
    }
  }
}

function isSplitIndex(view: DataView, bytes: Buffer, start: number): boolean {
  let position = start;

  while (position + 8 <= bytes.length - CHECKSUM_BYTES) {
    if (bytes.toString('latin1', position, position + 4) === 'link') {
      return true;
    }

    position += 8 + view.getUint32(position + 4);
  }

  return false;
}
