import { Magic, Version, CODEC_NONE, CODEC_ZSTD, Bundle, Limits, DefaultLimits, LensRef, Codec } from "./types";
import { BadMagicError, BadVersionError, CorruptError, TooLargeError, CodecError } from "./errors";

function failTooLarge(field: string, size: number, limit: number): never {
  throw new TooLargeError(field, size, limit);
}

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

function encodeHeaderParts(query: string, sdl: string, lenses: LensRef[], lim: Limits): Uint8Array[] {
  const enc = new TextEncoder();
  const q = enc.encode(query);
  const s = enc.encode(sdl);

  if (q.length > lim.MaxQueryBytes) failTooLarge("header.query", q.length, lim.MaxQueryBytes);
  if (s.length > lim.MaxSdlBytes) failTooLarge("header.sdl", s.length, lim.MaxSdlBytes);
  if (lenses.length > lim.MaxLensRefs) failTooLarge("header.lenses.count", lenses.length, lim.MaxLensRefs);

  for (let idx = 0; idx < lenses.length; idx++) {
    const lr = lenses[idx];
    if (lr.ID !== idx + 1) throw new CorruptError("viewbundle: lens IDs must be positional (1..N)");
    if (lr.Args.length > lim.MaxArgsBytes) {
      failTooLarge(`header.lenses[${idx + 1}].args`, lr.Args.length, lim.MaxArgsBytes);
    }
  }

  const parts: Uint8Array[] = [];
  parts.push(enc.encode(Magic));
  parts.push(new Uint8Array([Version]));

  parts.push(u32le(q.length));
  parts.push(q);

  parts.push(u32le(s.length));
  parts.push(s);

  parts.push(u16le(lenses.length));

  for (const lr of lenses) {
    parts.push(u32le(lr.ID));
    parts.push(u32le(lr.Args.length));
    parts.push(lr.Args);
  }

  return parts;
}

export function Encode(b: Bundle, lim: Limits = DefaultLimits()): Uint8Array {
  if (b.LensCodec !== CODEC_NONE && b.LensCodec !== CODEC_ZSTD) throw new CodecError(b.LensCodec);
  if (b.LensBlob.length > lim.MaxLensBlobBytes) failTooLarge("lensBlob", b.LensBlob.length, lim.MaxLensBlobBytes);

  const parts = encodeHeaderParts(b.Header.Query, b.Header.Sdl, b.Header.Lenses, lim);

  parts.push(new Uint8Array([b.LensCodec & 0xff]));
  parts.push(u32le(b.LensBlob.length));
  parts.push(b.LensBlob);

  const wire = join(parts);

  if (wire.length > lim.MaxWireBytes) failTooLarge("wire", wire.length, lim.MaxWireBytes);
  return wire;
}

export function Decode(wire: Uint8Array, lim: Limits = DefaultLimits()): Bundle {
  const dec = new TextDecoder();

  if (wire.length < 3 + 1 + 4 + 4 + 2 + 1 + 4) throw new CorruptError();

  const magic = dec.decode(wire.slice(0, 3));
  if (magic !== Magic) throw new BadMagicError();

  const ver = wire[3];
  if (ver !== Version) throw new BadVersionError();

  let i = 4;

  const qLen = readU32le(wire, i); i = qLen.i;
  if (qLen.v > lim.MaxQueryBytes) failTooLarge("header.query", qLen.v, lim.MaxQueryBytes);
  if (i + qLen.v > wire.length) throw new CorruptError();
  const query = dec.decode(wire.slice(i, i + qLen.v)); i += qLen.v;

  const sLen = readU32le(wire, i); i = sLen.i;
  if (sLen.v > lim.MaxSdlBytes) failTooLarge("header.sdl", sLen.v, lim.MaxSdlBytes);
  if (i + sLen.v > wire.length) throw new CorruptError();
  const sdl = dec.decode(wire.slice(i, i + sLen.v)); i += sLen.v;

  const lc = readU16le(wire, i); i = lc.i;
  if (lc.v > lim.MaxLensRefs) failTooLarge("header.lenses.count", lc.v, lim.MaxLensRefs);

  const lenses: LensRef[] = [];
  for (let idx = 0; idx < lc.v; idx++) {
    const id = readU32le(wire, i); i = id.i;
    const aLen = readU32le(wire, i); i = aLen.i;

    if (aLen.v > lim.MaxArgsBytes) failTooLarge(`header.lenses[${idx + 1}].args`, aLen.v, lim.MaxArgsBytes);
    if (i + aLen.v > wire.length) throw new CorruptError();

    const args = wire.slice(i, i + aLen.v);
    i += aLen.v;

    lenses.push({ ID: id.v, Args: args });
  }

  for (let idx = 0; idx < lenses.length; idx++) {
    if (lenses[idx].ID !== idx + 1) throw new CorruptError("viewbundle: lens IDs must be positional (1..N)");
  }

  if (i >= wire.length) throw new CorruptError();
  const codec = wire[i] as Codec;
  i++;

  if (codec !== CODEC_NONE && codec !== CODEC_ZSTD) throw new CodecError(codec);

  const lbLen = readU32le(wire, i); i = lbLen.i;
  if (lbLen.v > lim.MaxLensBlobBytes) failTooLarge("lensBlob", lbLen.v, lim.MaxLensBlobBytes);
  if (i + lbLen.v > wire.length) throw new CorruptError();

  const lensBlob = wire.slice(i, i + lbLen.v);

  return {
    Header: { Query: query, Sdl: sdl, Lenses: lenses },
    LensCodec: codec,
    LensBlob: lensBlob
  };
}

/**
 * Header-only decode that still preserves LensCodec + LensBlob bytes,
 * so you can re-encode without losing lenses.
 */
export function DecodeHeader(
  wire: Uint8Array,
  lim: Limits = DefaultLimits()
): { Header: Bundle["Header"]; LensCodec: Codec; LensBlob: Uint8Array } {
  // Parse fully, but you never touch lensBlob content.
  const b = Decode(wire, lim);
  return { Header: b.Header, LensCodec: b.LensCodec, LensBlob: b.LensBlob };
}

/**
 * Header-only encode that keeps the provided LensCodec + LensBlob intact.
 * This is what your precompile wants after editing SDL.
 */
export function EncodeHeader(
  partial: { Header: Bundle["Header"]; LensCodec: Codec; LensBlob: Uint8Array },
  lim: Limits = DefaultLimits()
): Uint8Array {
  if (partial.LensCodec !== CODEC_NONE && partial.LensCodec !== CODEC_ZSTD) {
    throw new CodecError(partial.LensCodec);
  }
  if (partial.LensBlob.length > lim.MaxLensBlobBytes) {
    failTooLarge("lensBlob", partial.LensBlob.length, lim.MaxLensBlobBytes);
  }

  const parts = encodeHeaderParts(
    partial.Header.Query,
    partial.Header.Sdl,
    partial.Header.Lenses,
    lim
  );

  parts.push(new Uint8Array([partial.LensCodec & 0xff]));
  parts.push(u32le(partial.LensBlob.length));
  parts.push(partial.LensBlob);

  const wire = join(parts);

  if (wire.length > lim.MaxWireBytes) failTooLarge("wire", wire.length, lim.MaxWireBytes);
  return wire;
}
