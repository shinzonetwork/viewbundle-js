import * as zstd from "@dweb-browser/zstd-wasm";
import getWasmBuffer from "@dweb-browser/zstd-wasm/zstd_wasm_bg_wasm";

const DEFAULT_LEVEL = 7;

export type ZstdImpl = {
  compress(raw: Uint8Array): Promise<Uint8Array>;
  decompress(comp: Uint8Array): Promise<Uint8Array>;
};

export function makeBrowserZstd(): ZstdImpl {
  let ready: Promise<void> | null = null;

  async function ensureReady(): Promise<void> {
    if (ready) return ready;

    ready = (async () => {
      const wasmModule = getWasmBuffer();

      const anyZ = zstd as any;
      if (typeof anyZ.initSync !== "function") {
        throw new Error("viewbundle: zstd initSync missing at runtime");
      }
      anyZ.initSync({ module: wasmModule });
    })();

    return ready;
  }

  return {
    async compress(raw: Uint8Array): Promise<Uint8Array> {
      if (raw.length === 0) return raw;
      await ensureReady();
      return (zstd as any).compress(raw, DEFAULT_LEVEL) as Uint8Array;
    },

    async decompress(comp: Uint8Array): Promise<Uint8Array> {
      if (comp.length === 0) return comp;
      await ensureReady();
      return (zstd as any).decompress(comp) as Uint8Array;
    },
  };
}
