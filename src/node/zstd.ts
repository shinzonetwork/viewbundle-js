import * as zstd from "zstd-napi";

export type ZstdImpl = {
  compress(raw: Uint8Array): Uint8Array;
  decompress(comp: Uint8Array): Uint8Array;
};

export function makeNodeZstd(): ZstdImpl {
  return {
    compress(raw: Uint8Array): Uint8Array {
      if (raw.length === 0) return raw;
      return zstd.compress(raw);
    },
    decompress(comp: Uint8Array): Uint8Array {
      if (comp.length === 0) return comp;
      return zstd.decompress(comp);
    },
  };
}
