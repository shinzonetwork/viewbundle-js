import { CorruptError } from "./errors";

function u16le(n: number): Uint8Array {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, n & 0xffff, true);
  return b;
}

function u32le(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0, true);
  return b;
}

function readU16le(buf: Uint8Array, i: number): { v: number; i: number } {
  if (i + 2 > buf.length) throw new CorruptError();
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return { v: dv.getUint16(i, true), i: i + 2 };
}

function readU32le(buf: Uint8Array, i: number): { v: number; i: number } {
  if (i + 4 > buf.length) throw new CorruptError();
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return { v: dv.getUint32(i, true), i: i + 4 };
}

function join(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/**
 * Layout:
 *  COUNT u16 LE
 *  repeat COUNT:
 *    WASM_LEN u32 LE
 *    WASM_BYTES
 */
export function EncodeLensBlobOrdered(wasms: Uint8Array[]): Uint8Array {
  const parts: Uint8Array[] = [];
  parts.push(u16le(wasms.length));
  for (const w of wasms) {
    parts.push(u32le(w.length));
    parts.push(w);
  }
  return join(parts);
}

export function DecodeLensBlobOrdered(bz: Uint8Array): Uint8Array[] {
  if (bz.length < 2) throw new CorruptError();

  let i = 0;
  const n = readU16le(bz, i);
  i = n.i;

  const out: Uint8Array[] = [];
  for (let j = 0; j < n.v; j++) {
    const l = readU32le(bz, i);
    i = l.i;

    if (i + l.v > bz.length) throw new CorruptError();
    out.push(bz.slice(i, i + l.v));
    i += l.v;
  }

  return out;
}
