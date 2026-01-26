import { Bundle, CODEC_NONE, CODEC_ZSTD, Codec, DefaultLimits, LensRef, View } from "./types";
import { Encode, Decode, DecodeHeader, EncodeHeader } from "./codec";
import { EncodeLensBlobOrdered, DecodeLensBlobOrdered } from "./lensblob";
import { CodecError, DecompressedTooLargeError, MismatchError } from "./errors";
import { base64ToBytes, bytesToBase64 } from "./base64";

export type ZstdImpl = {
  compress(raw: Uint8Array): Uint8Array | Promise<Uint8Array>;
  decompress(comp: Uint8Array): Uint8Array | Promise<Uint8Array>;
};

export class Bundler {
  MaxDecompressedLensBlob: number;
  private zstd: ZstdImpl;

  constructor(zstdImpl: ZstdImpl, opts?: { MaxDecompressedLensBlob?: number }) {
    this.zstd = zstdImpl;
    this.MaxDecompressedLensBlob = opts?.MaxDecompressedLensBlob ?? 0;
  }

  async BundleView(v: View): Promise<Uint8Array> {
    const enc = new TextEncoder();

    const refs: LensRef[] = [];
    const wasms: Uint8Array[] = [];

    for (let idx = 0; idx < v.Transform.Lenses.length; idx++) {
      const id = idx + 1;
      const lens = v.Transform.Lenses[idx];

      const wasm = base64ToBytes(lens.Path);
      const args = enc.encode(lens.Arguments ?? "");

      refs.push({ ID: id, Args: args });
      wasms.push(wasm);
    }

    const rawBlob = EncodeLensBlobOrdered(wasms);

    let codec: Codec = CODEC_NONE;
    let blob: Uint8Array = rawBlob;

    if (rawBlob.length > 0) {
      codec = CODEC_ZSTD;
      blob = await this.zstd.compress(rawBlob);
    }

    const b: Bundle = {
      Header: { Query: v.Query, Sdl: v.Sdl, Lenses: refs },
      LensCodec: codec,
      LensBlob: blob
    };

    return Encode(b, DefaultLimits());
  }

  async UnbundleView(wire: Uint8Array): Promise<View> {
    const b = Decode(wire, DefaultLimits());

    const maxOut = this.MaxDecompressedLensBlob > 0
      ? this.MaxDecompressedLensBlob
      : DefaultLimits().MaxLensBlobBytes;

    let rawBlob: Uint8Array;

    if (b.LensCodec === CODEC_NONE) {
      rawBlob = b.LensBlob;
    } else if (b.LensCodec === CODEC_ZSTD) {
      const out = await this.zstd.decompress(b.LensBlob);
      if (maxOut > 0 && out.length > maxOut) throw new DecompressedTooLargeError();
      rawBlob = out;
    } else {
      throw new CodecError(b.LensCodec);
    }

    const wasms = DecodeLensBlobOrdered(rawBlob);
    if (wasms.length !== b.Header.Lenses.length) throw new MismatchError();

    const dec = new TextDecoder();
    const lenses = wasms.map((w, i) => ({
      Path: bytesToBase64(w),
      Arguments: dec.decode(b.Header.Lenses[i].Args)
    }));

    return {
      Query: b.Header.Query,
      Sdl: b.Header.Sdl,
      Transform: { Lenses: lenses }
    };
  }

  DecodeHeader(wire: Uint8Array) {
    return DecodeHeader(wire, DefaultLimits());
  }

  EncodeHeader(partial: { Header: Bundle["Header"]; LensCodec: Codec; LensBlob: Uint8Array }) {
    return EncodeHeader(partial, DefaultLimits());
  }
}
