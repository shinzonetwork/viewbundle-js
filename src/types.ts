export const Magic = "VWL" as const;
export const Version = 1 as const;

export const CODEC_NONE = 0 as const;
export const CODEC_ZSTD = 1 as const;

export type Codec = typeof CODEC_NONE | typeof CODEC_ZSTD;

export type View = {
  Query: string;
  Sdl: string;
  Transform: Transform;
};

export type Transform = {
  Lenses: Lens[];
};

export type Lens = {
  Path: string;       // base64(WASM bytes)
  Arguments: string;  // string (often JSON)
};

export type Bundle = {
  Header: Header;
  LensCodec: Codec;
  LensBlob: Uint8Array;
};

export type Header = {
  Query: string;
  Sdl: string;
  Lenses: LensRef[];
};

export type LensRef = {
  ID: number;       // positional 1..N
  Args: Uint8Array; // raw bytes
};

export type Limits = {
  MaxWireBytes: number;
  MaxQueryBytes: number;
  MaxSdlBytes: number;
  MaxArgsBytes: number;
  MaxLensRefs: number;
  MaxLensBlobBytes: number;
};

export function DefaultLimits(): Limits {
  return {
    MaxWireBytes: 384 * 1024,           // 393,216 B raw => base64 = 512 KiB (exact)
    MaxQueryBytes: 8 * 1024,            // 8 KiB
    MaxSdlBytes: 8 * 1024,              // 8 KiB
    MaxArgsBytes: 64 * 1024,            // 64 KiB per lens args
    MaxLensRefs: 256,                   // keeps header sane
    MaxLensBlobBytes: 10 * 1024 * 1024  // 10 MiB carried bytes (wire cap stops first)
  };
}
