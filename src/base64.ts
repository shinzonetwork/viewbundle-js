function hasBrowserBase64(): boolean {
  return typeof globalThis.btoa === "function" && typeof globalThis.atob === "function";
}

function hasNodeBuffer(): boolean {
  return typeof (globalThis as any).Buffer !== "undefined";
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (hasNodeBuffer()) {
    return (globalThis as any).Buffer.from(bytes).toString("base64");
  }

  if (!hasBrowserBase64()) {
    throw new Error("base64: no encoder available in this environment");
  }

  let bin = "";
  const chunk = 0x8000;
  // Avoid call-stack limits by chunking
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    bin += String.fromCharCode(...slice);
  }
  return globalThis.btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  if (hasNodeBuffer()) {
    const buf = (globalThis as any).Buffer.from(b64, "base64");
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  if (!hasBrowserBase64()) {
    throw new Error("base64: no decoder available in this environment");
  }

  const bin = globalThis.atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
